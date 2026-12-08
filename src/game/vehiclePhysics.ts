import * as THREE from 'three';
import type { TransmissionMode, WeatherMode } from './types';

export interface DrivetrainInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  /** When true (keyboard S / ArrowDown from standstill), holding brake at 0 km/h smoothly engages reverse */
  allowAutoReverse?: boolean;
  clutch: number; // 0..1 (1 = fully pressed / disengaged, 0 = engaged)
  handbrake: boolean;
  steerInput: number; // -1..1
  yawRate: number; // rad/s
  isOffRoad: boolean;
  weather: WeatherMode;
  wetness: number; // 0..1
}

export interface FourWheelSuspensionState {
  /** Individual vertical compression in meters for [FL, FR, RL, RR] */
  wheelCompression: [number, number, number, number];
  /** Chassis pitch (rad) from acceleration squat & brake dive */
  pitchRad: number;
  /** Chassis roll (rad) from cornering lateral G */
  rollRad: number;
  /** Vertical chassis heave (m) from bumps and suspension oscillation */
  heaveY: number;
  /** Effective tire grip multiplier (0.55..1.0) */
  gripFactor: number;
  /** Tire slip / hydroplane intensity (0..1) */
  tireSlip: number;
}

export interface DrivetrainSnapshot {
  transmissionMode: TransmissionMode;
  /** -1 = R, 0 = N, 1..5 = forward gears */
  gearIndex: number;
  gearLabel: string;
  rpm: number; // 0..6800
  rpmRatio: number; // 0..1
  clutchLevel: number; // 0..1 (1 = pressed)
  engineStalled: boolean;
  starterCranking: boolean;
  shiftHint: 'up' | 'down' | 'clutch' | null;
  suspension: FourWheelSuspensionState;
}

const GEAR_RATIOS: Record<number, number> = {
  [-1]: -3.45,
  0: 0,
  1: 3.62,
  2: 2.08,
  3: 1.38,
  4: 1.0,
  5: 0.78,
};

const FINAL_DRIVE = 3.95;
const WHEEL_RADIUS_M = 0.34;
const IDLE_RPM = 850;
const STALL_RPM = 520;
const REDLINE_RPM = 6400;
const MAX_RPM = 6800;

/**
 * Realistic automotive powertrain (torque curve, 5-speed + Reverse gearbox,
 * progressive clutch friction bite-point, engine stall & starter crank)
 * paired with a 4-wheel spring-damper suspension & weather grip model.
 */
export class RealisticVehiclePhysics {
  public transmissionMode: TransmissionMode = 'automatic';
  public gearIndex = 1; // -1 = R, 0 = N, 1..5
  public autoReverseEngaged = false;
  public rpm = IDLE_RPM;
  public clutchLevel = 0; // 0 = engaged, 1 = pressed
  public engineStalled = false;
  public starterCranking = false;

  private starterTimer = 0;
  private stallShudderTimer = 0;
  private ignitionGraceTimer = 1.6;
  private autoClutchPulseTimer = 0;
  private autoShiftCooldown = 0;
  private prevSpeedMs = 0;
  private simTime = 0;

  // 4-wheel spring-damper state [FL, FR, RL, RR]
  private wheelDisp: [number, number, number, number] = [0, 0, 0, 0];
  private wheelVel: [number, number, number, number] = [0, 0, 0, 0];
  private pitchRad = 0;
  private rollRad = 0;
  private heaveY = 0;
  private tireSlip = 0;
  private gripFactor = 1.0;

  public reset(): void {
    this.gearIndex = this.transmissionMode === 'manual' ? 1 : 0;
    this.autoReverseEngaged = false;
    this.rpm = IDLE_RPM;
    this.clutchLevel = 0;
    this.engineStalled = false;
    this.starterCranking = false;
    this.starterTimer = 0;
    this.stallShudderTimer = 0;
    this.ignitionGraceTimer = 1.8;
    this.autoClutchPulseTimer = 0;
    this.autoShiftCooldown = 0;
    this.prevSpeedMs = 0;
    this.wheelDisp = [0, 0, 0, 0];
    this.wheelVel = [0, 0, 0, 0];
    this.pitchRad = 0;
    this.rollRad = 0;
    this.heaveY = 0;
    this.tireSlip = 0;
    this.gripFactor = 1.0;
  }

  public setTransmissionMode(mode: TransmissionMode, currentSpeedMs: number): void {
    this.transmissionMode = mode;
    this.ignitionGraceTimer = 1.6;
    if (mode === 'automatic') {
      this.engineStalled = false;
      this.starterCranking = false;
      this.clutchLevel = 0;
      this.autoReverseEngaged = currentSpeedMs < -0.5;
      this.syncAutomaticGear(currentSpeedMs);
    } else {
      // Pick an appropriate gear for the current speed so switching mid-drive feels seamless
      const kmh = Math.abs(currentSpeedMs) * 3.6;
      if (currentSpeedMs < -0.5 || this.autoReverseEngaged) this.gearIndex = -1;
      else if (kmh < 25) this.gearIndex = 1;
      else if (kmh < 48) this.gearIndex = 2;
      else if (kmh < 74) this.gearIndex = 3;
      else if (kmh < 102) this.gearIndex = 4;
      else this.gearIndex = 5;
      this.autoReverseEngaged = false;
    }
  }

  /**
   * Upshift:
   * - Manual: R -> N -> 1 -> 2 -> 3 -> 4 -> 5.
   * - Automatic: R -> D (Drive).
   */
  public shiftUp(clutchPressed: boolean, currentSpeedMs = 0): { shifted: boolean; groundGears: boolean } {
    if (this.transmissionMode === 'automatic') {
      if (!this.autoReverseEngaged) return { shifted: false, groundGears: false };
      if (currentSpeedMs < -1.8) return { shifted: false, groundGears: true };
      this.autoReverseEngaged = false;
      this.syncAutomaticGear(Math.max(0, currentSpeedMs));
      return { shifted: true, groundGears: false };
    }
    if (this.gearIndex >= 5) return { shifted: false, groundGears: false };
    if (!clutchPressed && this.clutchLevel < 0.35) {
      this.autoClutchPulseTimer = 0.24;
    }
    this.gearIndex = Math.min(5, this.gearIndex + 1);
    return { shifted: true, groundGears: false };
  }

  /**
   * Downshift:
   * - Manual: 5 -> 4 -> 3 -> 2 -> 1 -> N -> R.
   * - Automatic: D -> R (Reverse, only when stopped or crawling slowly).
   */
  public shiftDown(clutchPressed: boolean, currentSpeedMs: number): { shifted: boolean; groundGears: boolean } {
    if (this.transmissionMode === 'automatic') {
      if (this.autoReverseEngaged) return { shifted: false, groundGears: false };
      if (currentSpeedMs > 1.8) return { shifted: false, groundGears: true };
      this.autoReverseEngaged = true;
      this.gearIndex = -1;
      return { shifted: true, groundGears: false };
    }
    if (this.gearIndex <= -1) return { shifted: false, groundGears: false };
    // Prevent engaging Reverse while moving forward fast
    if (this.gearIndex === 0 && currentSpeedMs > 1.6) {
      return { shifted: false, groundGears: true };
    }
    if (!clutchPressed && this.clutchLevel < 0.35) {
      this.autoClutchPulseTimer = 0.24;
    }
    this.gearIndex = Math.max(-1, this.gearIndex - 1);
    return { shifted: true, groundGears: false };
  }

  public startEngine(): boolean {
    if (!this.engineStalled && !this.starterCranking) return false;
    this.starterCranking = true;
    this.starterTimer = 0.42;
    this.ignitionGraceTimer = 2.0;
    return true;
  }

  private syncAutomaticGear(speedMs: number): void {
    if (this.autoReverseEngaged || speedMs < -0.25) {
      this.gearIndex = -1;
      return;
    }
    const kmh = Math.abs(speedMs) * 3.6;
    if (kmh < 0.7) {
      this.gearIndex = 0;
    } else if (kmh < 22) {
      this.gearIndex = 1;
    } else if (kmh < 44) {
      this.gearIndex = 2;
    } else if (kmh < 70) {
      this.gearIndex = 3;
    } else if (kmh < 96) {
      this.gearIndex = 4;
    } else {
      this.gearIndex = 5;
    }
  }

  /** Smooth 1.6L petrol/diesel driving-school sedan torque curve (0..1 normalized peak) */
  private normalizedEngineTorque(rpm: number): number {
    const clamped = THREE.MathUtils.clamp(rpm, 500, MAX_RPM);
    if (clamped < 1200) {
      return 0.52 + ((clamped - 500) / 700) * 0.28;
    }
    if (clamped < 3400) {
      return 0.8 + ((clamped - 1200) / 2200) * 0.2;
    }
    if (clamped < 5600) {
      return 1.0 - ((clamped - 3400) / 2200) * 0.16;
    }
    return Math.max(0.24, 0.84 - ((clamped - 5600) / 1200) * 0.6);
  }

  /**
   * Advances longitudinal speed (m/s), engine RPM, clutch engagement, stall state,
   * and 4-wheel suspension dynamics for one simulation step.
   */
  public step(
    dt: number,
    currentSpeedMs: number,
    input: DrivetrainInput
  ): {
    speedMs: number;
    stalledJustNow: boolean;
    startedJustNow: boolean;
    snapshot: DrivetrainSnapshot;
  } {
    this.simTime += dt;
    let speedMs = currentSpeedMs;
    let stalledJustNow = false;
    let startedJustNow = false;

    if (this.ignitionGraceTimer > 0) {
      this.ignitionGraceTimer = Math.max(0, this.ignitionGraceTimer - dt);
    }
    if (this.autoClutchPulseTimer > 0) {
      this.autoClutchPulseTimer = Math.max(0, this.autoClutchPulseTimer - dt);
    }

    // 1. Dynamic surface grip factor (Dry -> Wet -> Storm -> Off-road grass)
    const weatherGrip =
      input.weather === 'storm'
        ? 0.64
        : input.weather === 'rain'
          ? 0.80
          : 1.0 - input.wetness * 0.18;
    const baseGrip = input.isOffRoad ? Math.min(weatherGrip, 0.62) : weatherGrip;
    // Subtle hydroplaning reduction above 70 km/h in rain/storm
    const kmhAbs = Math.abs(speedMs) * 3.6;
    const hydroplaneLoss =
      input.wetness > 0.35 && kmhAbs > 65
        ? THREE.MathUtils.clamp(((kmhAbs - 65) / 55) * input.wetness * 0.22, 0, 0.24)
        : 0;
    this.gripFactor = Math.max(0.48, baseGrip - hydroplaneLoss);

    // 2. Smooth clutch pedal progression (faster press, gentle bite-point release for keyboard/touch)
    const autoClutchActive = this.autoClutchPulseTimer > 0 ? 0.92 : 0;
    const targetClutch =
      this.transmissionMode === 'manual' ? Math.max(input.clutch, autoClutchActive) : 0;
    const clutchRate = targetClutch > this.clutchLevel ? 18 : 6.2;
    this.clutchLevel = THREE.MathUtils.damp(this.clutchLevel, targetClutch, clutchRate, dt);

    // Non-linear realistic clutch bite point: disengaged above 0.78, full lock below 0.14
    const rawClutchEngagement = THREE.MathUtils.clamp(
      1 - THREE.MathUtils.smoothstep(this.clutchLevel, 0.14, 0.8),
      0,
      1
    );

    // Handle starter motor cranking
    if (this.starterCranking) {
      this.starterTimer -= dt;
      this.rpm = 380 + Math.sin(this.simTime * 38) * 65;
      if (this.starterTimer <= 0) {
        this.starterCranking = false;
        this.engineStalled = false;
        this.ignitionGraceTimer = 1.8;
        // If stopped in a high gear (>= 2), drop cleanly into 1st so the car won't immediately re-stall
        if (this.transmissionMode === 'manual' && this.gearIndex >= 2 && Math.abs(speedMs) < 2.2) {
          this.gearIndex = 1;
        }
        this.rpm = IDLE_RPM + 260;
        startedJustNow = true;
      }
    }

    const maxForwardMs = 132 / 3.6;
    const maxReverseMs = -22 / 3.6;

    // 3. Longitudinal Powertrain Physics
    if (this.transmissionMode === 'automatic') {
      this.engineStalled = false;
      this.autoShiftCooldown = Math.max(0, this.autoShiftCooldown - dt);

      if (input.handbrake) {
        const decel = 15.5 * this.gripFactor * dt;
        speedMs = Math.abs(speedMs) <= decel ? 0 : speedMs - Math.sign(speedMs) * decel;
      } else if (input.brake > 0.04) {
        if (input.allowAutoReverse && speedMs <= 0.35) {
          // Keyboard back key at standstill / already reversing: smoothly drive in reverse
          speedMs = Math.max(maxReverseMs, speedMs - 3.2 * this.gripFactor * dt);
        } else {
          // Service brake decelerates cleanly to 0 km/h and holds stationary (never accidentally reverses on touch Brake!)
          const brakeDecel = (5.8 + 9.4 * input.brake) * this.gripFactor * dt;
          speedMs = Math.abs(speedMs) <= brakeDecel ? 0 : speedMs - Math.sign(speedMs) * brakeDecel;
        }
      } else if (input.throttle > 0.04) {
        if (this.autoReverseEngaged) {
          if (speedMs > 0.15) {
            const slowDecel = 7.5 * this.gripFactor * dt;
            speedMs = Math.max(0, speedMs - slowDecel);
          } else {
            const revAccel = 3.2 * (0.35 + 0.65 * input.throttle) * (0.75 + 0.25 * this.gripFactor);
            speedMs = Math.max(maxReverseMs, speedMs - revAccel * dt);
          }
        } else {
          if (speedMs < -0.15) {
            const slowDecel = 7.5 * this.gripFactor * dt;
            speedMs = Math.min(0, speedMs + slowDecel);
          } else {
            const maxAccel = speedMs < 8.5 ? 3.35 : speedMs < 18.0 ? 2.45 : speedMs < 27.0 ? 1.85 : 1.25;
            const effectiveAccel = maxAccel * (0.32 + 0.68 * input.throttle) * (0.72 + 0.28 * this.gripFactor);
            speedMs = Math.min(maxForwardMs, speedMs + effectiveAccel * dt);
          }
        }
      } else {
        const drag = (1.75 + 0.032 * Math.abs(speedMs)) * dt;
        speedMs = Math.abs(speedMs) <= drag ? 0 : speedMs - Math.sign(speedMs) * drag;
      }

      this.syncAutomaticGear(speedMs);
      const gearRatio = Math.abs(GEAR_RATIOS[this.gearIndex] ?? 0);
      if (this.gearIndex === 0) {
        const targetRpm = IDLE_RPM + input.throttle * 1800;
        this.rpm = THREE.MathUtils.damp(this.rpm, targetRpm, 7, dt);
      } else {
        const wheelRpm = (Math.abs(speedMs) / (2 * Math.PI * WHEEL_RADIUS_M)) * 60;
        const coupledRpm = wheelRpm * gearRatio * FINAL_DRIVE;
        const targetRpm = THREE.MathUtils.clamp(
          Math.max(IDLE_RPM + input.throttle * 650, coupledRpm),
          IDLE_RPM,
          REDLINE_RPM
        );
        this.rpm = THREE.MathUtils.damp(this.rpm, targetRpm, 10, dt);
      }
    } else {
      // =========================================================================
      // MANUAL TRANSMISSION + REAL CLUTCH BITE-POINT + ANTI-STALL LAUNCH ASSIST
      // =========================================================================
      const ratio = GEAR_RATIOS[this.gearIndex] ?? 0;
      const absRatio = Math.abs(ratio);
      const gearDir = Math.sign(ratio); // -1 for R, 0 for N, +1 for 1..5

      // Friendly recovery: if stalled and driver presses clutch + throttle, auto-crank ignition
      if (this.engineStalled && !this.starterCranking && this.clutchLevel > 0.55 && input.throttle > 0.2) {
        this.startEngine();
      }

      const wheelRpm = (speedMs / (2 * Math.PI * WHEEL_RADIUS_M)) * 60;
      const drivableWheelRpm = Math.max(0, wheelRpm * gearDir);
      const coupledEngineRpm = drivableWheelRpm * absRatio * FINAL_DRIVE;

      // In 1st gear or Reverse at standstill/low speed, simulate smooth clutch bite-point slip
      // so the engine stays idling when stopped and launches smoothly on keyboard/touch throttle.
      const isLaunchGear = this.gearIndex === 1 || this.gearIndex === -1;
      const lowSpeedLaunchSlip =
        isLaunchGear && Math.abs(speedMs) < 3.4
          ? THREE.MathUtils.clamp(Math.abs(speedMs) / 3.4, 0, 1)
          : 1;
      // When stopped in 1st/R with no throttle, disengage friction smoothly so the car idles cleanly instead of stalling
      const idleStandstillDisengage =
        isLaunchGear && Math.abs(speedMs) < 0.8 && input.throttle < 0.05 && input.brake >= 0
          ? 0
          : 1;
      const clutchEngagement =
        rawClutchEngagement *
        idleStandstillDisengage *
        (isLaunchGear && input.throttle > 0.04 ? Math.max(0.55, lowSpeedLaunchSlip) : 1);

      if (this.engineStalled) {
        this.rpm = THREE.MathUtils.damp(this.rpm, 0, 12, dt);
        const drag = (2.1 + 0.04 * Math.abs(speedMs) + (gearDir !== 0 ? rawClutchEngagement * 2.2 : 0)) * dt;
        speedMs = Math.abs(speedMs) <= drag ? 0 : speedMs - Math.sign(speedMs) * drag;
      } else if (!this.starterCranking) {
        // Free-revving RPM target when clutch is pressed, in Neutral, or idling at standstill in 1st/R
        const freeRpmTarget =
          IDLE_RPM + input.throttle * (REDLINE_RPM - IDLE_RPM) * 0.9;

        if (gearDir === 0 || clutchEngagement < 0.04) {
          const revRate = input.throttle > 0.05 ? 7.5 : 4.5;
          this.rpm = THREE.MathUtils.damp(this.rpm, freeRpmTarget, revRate, dt);
        } else {
          // Coupled through clutch friction disc!
          const launchRpmFloor = isLaunchGear
            ? IDLE_RPM + input.throttle * 1650
            : IDLE_RPM * (1 - clutchEngagement * 0.55) + input.throttle * 1200;
          const targetCoupled = Math.max(coupledEngineRpm, launchRpmFloor);
          const blendRpm = THREE.MathUtils.lerp(freeRpmTarget, targetCoupled, clutchEngagement);
          this.rpm = THREE.MathUtils.damp(this.rpm, Math.min(MAX_RPM, blendRpm), 10, dt);

          // Realistic stall check: lugging a HIGH gear (2nd–5th) at very low speed with clutch engaged
          const luggingHighGear =
            this.ignitionGraceTimer <= 0 &&
            this.gearIndex >= 2 &&
            rawClutchEngagement > 0.72 &&
            coupledEngineRpm < 620 &&
            input.throttle < (this.gearIndex >= 3 ? 0.55 : 0.25);

          if (luggingHighGear) {
            this.rpm -= (480 + (this.gearIndex - 1) * 260) * rawClutchEngagement * dt;
            if (this.rpm < STALL_RPM) {
              this.engineStalled = true;
              this.stallShudderTimer = 0.42;
              this.rpm = 0;
              stalledJustNow = true;
            }
          }

          if (!this.engineStalled) {
            // Compute tractive acceleration from gear ratio & torque curve
            const torque = this.normalizedEngineTorque(this.rpm);
            const revLimitCut = this.rpm > REDLINE_RPM ? 0.14 : 1.0;

            const driveFactor = input.throttle;
            // Force scales with gear ratio (1st = strong launch, 5th = highway cruising)
            const rawAccel = driveFactor * torque * absRatio * 1.25 * clutchEngagement * revLimitCut;
            // Grip-limited wheel traction
            const tractionLimit = 5.4 * this.gripFactor;
            const appliedAccel = Math.min(rawAccel, tractionLimit);

            // Engine braking when off-throttle while rolling in gear
            const engineBrake =
              input.throttle < 0.04 && Math.abs(speedMs) > 0.6
                ? (0.45 + absRatio * 0.32) * clutchEngagement
                : 0;

            if (gearDir > 0) {
              if (speedMs < -0.2 && driveFactor > 0.08) {
                speedMs = Math.min(0, speedMs + appliedAccel * dt * 2.2);
              } else {
                speedMs += (appliedAccel - engineBrake) * dt;
                // Cap speed naturally by gear redline
                const gearMaxMs =
                  ((REDLINE_RPM / (absRatio * FINAL_DRIVE)) / 60) * (2 * Math.PI * WHEEL_RADIUS_M);
                if (speedMs > gearMaxMs) {
                  speedMs = THREE.MathUtils.damp(speedMs, gearMaxMs, 4, dt);
                }
              }
            } else {
              // Reverse gear (-1)
              if (speedMs > 0.2 && driveFactor > 0.08) {
                speedMs = Math.max(0, speedMs - appliedAccel * dt * 2.2);
              } else {
                speedMs -= (appliedAccel - engineBrake) * dt;
                speedMs = Math.max(maxReverseMs, speedMs);
              }
            }
          }
        }
      }

      // Service brake & handbrake always work independently of gear/clutch
      if (input.handbrake) {
        const decel = 15.8 * this.gripFactor * dt;
        speedMs = Math.abs(speedMs) <= decel ? 0 : speedMs - Math.sign(speedMs) * decel;
      } else if (input.brake > 0.04) {
        const brakeDecel = (5.8 + 9.4 * input.brake) * this.gripFactor * dt;
        speedMs = Math.abs(speedMs) <= brakeDecel ? 0 : speedMs - Math.sign(speedMs) * brakeDecel;
      } else {
        // Aero + rolling resistance
        const aeroDrag = (0.65 + 0.022 * Math.abs(speedMs) + 0.0008 * speedMs * speedMs) * dt;
        speedMs = Math.abs(speedMs) <= aeroDrag ? 0 : speedMs - Math.sign(speedMs) * aeroDrag;
      }

      speedMs = THREE.MathUtils.clamp(speedMs, maxReverseMs, maxForwardMs);
    }

    // 4. Four-Wheel Spring-Damper Suspension Dynamics
    const longAccel = (speedMs - this.prevSpeedMs) / Math.max(0.008, dt); // m/s^2 (+ accel, - brake)
    const clampedLongG = THREE.MathUtils.clamp(longAccel / 9.81, -1.2, 0.9);
    const lateralG = THREE.MathUtils.clamp((speedMs * input.yawRate) / 9.81, -1.0, 1.0);

    // Road micro-undulation & off-road roughness per wheel
    const speedNorm = Math.min(1, Math.abs(speedMs) / 9.0);
    const bumpAmp = input.isOffRoad ? 0.042 * speedNorm : 0.0045 * speedNorm;
    const stallKick =
      this.stallShudderTimer > 0
        ? Math.sin(this.stallShudderTimer * 58) * (this.stallShudderTimer / 0.42) * 0.026
        : 0;
    if (this.stallShudderTimer > 0) {
      this.stallShudderTimer = Math.max(0, this.stallShudderTimer - dt);
    }

    // Target static wheel loads: [FL, FR, RL, RR]
    const pitchTransfer = -clampedLongG * 0.042; // braking compresses front (+), accel compresses rear (-)
    const rollTransfer = lateralG * 0.052; // turning left compresses right wheels
    const targets: [number, number, number, number] = [
      pitchTransfer - rollTransfer + Math.sin(this.simTime * 17.5) * bumpAmp + stallKick,
      pitchTransfer + rollTransfer + Math.sin(this.simTime * 18.2 + 1.1) * bumpAmp - stallKick,
      -pitchTransfer - rollTransfer + Math.sin(this.simTime * 16.9 + 2.4) * bumpAmp + stallKick * 0.6,
      -pitchTransfer + rollTransfer + Math.sin(this.simTime * 17.8 + 3.7) * bumpAmp - stallKick * 0.6,
    ];

    const stiffness = 68.0; // spring k
    const damping = 11.5; // shock absorber c
    for (let i = 0; i < 4; i++) {
      const force = (targets[i] - this.wheelDisp[i]) * stiffness - this.wheelVel[i] * damping;
      this.wheelVel[i] += force * dt;
      this.wheelDisp[i] = THREE.MathUtils.clamp(
        this.wheelDisp[i] + this.wheelVel[i] * dt,
        -0.085,
        0.085
      );
    }

    const frontAvg = (this.wheelDisp[0] + this.wheelDisp[1]) * 0.5;
    const rearAvg = (this.wheelDisp[2] + this.wheelDisp[3]) * 0.5;
    const leftAvg = (this.wheelDisp[0] + this.wheelDisp[2]) * 0.5;
    const rightAvg = (this.wheelDisp[1] + this.wheelDisp[3]) * 0.5;

    // Positive rotation.x raises nose (acceleration squat); negative dips nose (brake dive)
    this.pitchRad = THREE.MathUtils.clamp((rearAvg - frontAvg) * 0.62, -0.052, 0.042);
    this.rollRad = THREE.MathUtils.clamp((leftAvg - rightAvg) * 0.85, -0.075, 0.075);
    this.heaveY = THREE.MathUtils.clamp(-(frontAvg + rearAvg) * 0.35, -0.04, 0.04);

    // Tire slip / hydroplane intensity (hard braking or fast cornering on wet asphalt)
    const hardBrakeSlip =
      input.brake > 0.7 && kmhAbs > 28 && this.gripFactor < 0.85
        ? (1 - this.gripFactor) * 1.4
        : 0;
    const cornerSlip =
      Math.abs(lateralG) > 0.38 * this.gripFactor && kmhAbs > 24
        ? THREE.MathUtils.clamp((Math.abs(lateralG) - 0.35 * this.gripFactor) * 1.6, 0, 1)
        : 0;
    const handbrakeSlip = input.handbrake && kmhAbs > 14 ? 0.85 : 0;
    const rawSlip = Math.min(1, Math.max(hardBrakeSlip, cornerSlip, handbrakeSlip));
    this.tireSlip = THREE.MathUtils.damp(this.tireSlip, rawSlip, 9, dt);

    this.prevSpeedMs = speedMs;

    return {
      speedMs,
      stalledJustNow,
      startedJustNow,
      snapshot: this.getSnapshot(),
    };
  }

  public getGearLabel(): string {
    if (this.gearIndex === -1) return 'R';
    if (this.gearIndex === 0) return 'N';
    return this.transmissionMode === 'automatic' ? `D${this.gearIndex}` : `${this.gearIndex}`;
  }

  public getSnapshot(): DrivetrainSnapshot {
    let shiftHint: 'up' | 'down' | 'clutch' | null = null;
    if (this.transmissionMode === 'manual') {
      if (this.engineStalled) {
        shiftHint = 'clutch';
      } else if (this.gearIndex >= 1 && this.gearIndex < 5 && this.rpm > 3400) {
        shiftHint = 'up';
      } else if (this.gearIndex > 1 && this.rpm < 1180 && this.clutchLevel < 0.3) {
        shiftHint = 'down';
      }
    }

    return {
      transmissionMode: this.transmissionMode,
      gearIndex: this.gearIndex,
      gearLabel: this.getGearLabel(),
      rpm: Math.round(this.rpm),
      rpmRatio: THREE.MathUtils.clamp(this.rpm / REDLINE_RPM, 0, 1),
      clutchLevel: this.clutchLevel,
      engineStalled: this.engineStalled,
      starterCranking: this.starterCranking,
      shiftHint,
      suspension: {
        wheelCompression: [
          this.wheelDisp[0],
          this.wheelDisp[1],
          this.wheelDisp[2],
          this.wheelDisp[3],
        ],
        pitchRad: this.pitchRad,
        rollRad: this.rollRad,
        heaveY: this.heaveY,
        gripFactor: this.gripFactor,
        tireSlip: this.tireSlip,
      },
    };
  }
}
