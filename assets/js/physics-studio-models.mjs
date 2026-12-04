const gravity = 9.8;
const soundSpeed = 340;
const waterHeatCapacity = 4200;
const vaporizationHeat = 2260000;
const tau = 2 * Math.PI;
const radians = degrees => degrees * Math.PI / 180;
export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const formatNumber = (value, places = 2) => String(Number(value.toFixed(places)));

export function parametersFor(experiment, input = {}) {
  return Object.fromEntries(experiment.controls.map(control => {
    const raw = input[control.key];
    if (control.options) {
      const value = control.options.some(option => option.value === raw) ? raw : control.initial;
      return [control.key, value];
    }
    const number = raw === undefined || raw === "" ? control.initial : Number(raw);
    const value = Number.isFinite(number) ? clamp(number, control.min, control.max) : control.initial;
    const steps = Math.round((value - control.min) / control.step);
    const rounded = Number((control.min + steps * control.step).toFixed(8));
    return [control.key, clamp(rounded, control.min, control.max)];
  }));
}

function metric(label, value, unit = "", places = 2) {
  const number = typeof value === "number" ? formatNumber(value, places) : value;
  return {label, value: number + (unit ? " " + unit : "")};
}

const models = {
  projectile(p) {
    const vx = p.speed * Math.cos(radians(p.angle));
    const vy = p.speed * Math.sin(radians(p.angle));
    const duration = 2 * vy / gravity;
    const range = vx * duration;
    const height = vy * vy / (2 * gravity);
    function position(t) {
      return {x: vx * t, y: Math.max(0, vy * t - gravity * t * t / 2), vx, vy: vy - gravity * t};
    }
    return {
      duration, screenTime: 5, range, height, position,
      readings(s) {
        return [metric("最大高度", height, "m"), metric("预计射程", range, "m"),
          metric("当前位置高度", s.y, "m"), metric("当前合速度", Math.hypot(s.vx, s.vy), "m/s")];
      }
    };
  },

  pendulum(p) {
    const omega = Math.sqrt(gravity / p.length);
    const period = tau / omega;
    const amplitude = radians(p.angle);
    return {
      duration: 2 * period, screenTime: 7, loop: true, period, amplitude,
      position(t) {
        return {angle: amplitude * Math.cos(omega * t),
          speed: p.length * amplitude * omega * Math.abs(Math.sin(omega * t))};
      },
      readings(s) {
        return [metric("周期（小角度）", period, "s"), metric("当前偏角", s.angle * 180 / Math.PI, "°"),
          metric("小球速率", s.speed, "m/s")];
      }
    };
  },

  buoyancy(p) {
    const side = 0.2;
    const volume = side ** 3;
    const floor = 0.56;
    const weight = p.object * volume * gravity;
    const duration = 6;
    const steps = 1440;
    const dt = duration / steps;
    let depth = -0.02, velocity = 0;
    const immersion = depth => clamp(depth / side, 0, 1);
    const samples = [depth];
    for (let i = 0; i < steps; i++) {
      const fraction = immersion(depth);
      const acceleration = gravity * (1 - p.liquid * fraction / p.object) - 5.8 * fraction * velocity;
      velocity += acceleration * dt;
      depth += velocity * dt;
      if (depth > floor) {
        depth = floor;
        velocity = 0;
      }
      samples.push(depth);
    }
    const result = p.object < p.liquid ? "漂浮" : (p.object === p.liquid ? "悬浮" : "沉底");
    return {
      duration, screenTime: 7, side, floor, weight,
      position(t) {
        const index = clamp(t / dt, 0, steps);
        const lower = Math.floor(index);
        const upper = Math.min(lower + 1, steps);
        const depth = samples[lower] + (index - lower) * (samples[upper] - samples[lower]);
        const fraction = immersion(depth);
        return {depth, fraction, force: p.liquid * gravity * volume * fraction};
      },
      readings(s) {
        return [metric("浸入比例", 100 * s.fraction, "%", 1), metric("浮力", s.force, "N"),
          metric("重力", weight, "N"), metric("趋向状态", result)];
      }
    };
  },

  collision(p) {
    const separation = 4.4, carLength = 0.78;
    const approach = p.speed - p.rightSpeed;
    const impact = (separation - carLength) / approach;
    const duration = impact + 1.45;
    const mass = p.leftMass + p.rightMass;
    const momentum = p.leftMass * p.speed + p.rightMass * p.rightSpeed;
    const nextLeft = (momentum - p.rightMass * p.bounce * approach) / mass;
    const nextRight = (momentum + p.leftMass * p.bounce * approach) / mass;
    const energy = (a, b) => (p.leftMass * a * a + p.rightMass * b * b) / 2;
    const initialEnergy = energy(p.speed, p.rightSpeed);
    return {
      duration, screenTime: 7.5, impact, carLength, initialEnergy,
      position(t) {
        const before = Math.min(impact, t), after = Math.max(0, t - impact);
        const v1 = t < impact ? p.speed : nextLeft;
        const v2 = t < impact ? p.rightSpeed : nextRight;
        return {
          x1: p.speed * before + nextLeft * after,
          x2: separation + p.rightSpeed * before + nextRight * after,
          v1, v2, momentum: p.leftMass * v1 + p.rightMass * v2, energy: energy(v1, v2)
        };
      },
      readings(s) {
        return [metric("左车速度", s.v1, "m/s"), metric("右车速度", s.v2, "m/s"),
          metric("系统动量", s.momentum, "kg·m/s"), metric("系统动能", s.energy, "J")];
      }
    };
  },

  spring(p) {
    const omega = Math.sqrt(p.stiffness / p.mass);
    const period = tau / omega;
    const duration = 3 * period;
    const energy = p.stiffness * p.amplitude ** 2 / 2;
    return {
      duration, screenTime: 1.65 * duration, loop: true, period, energy,
      position(t) {
        const x = p.amplitude * Math.cos(omega * t);
        const v = -p.amplitude * omega * Math.sin(omega * t);
        const elastic = p.stiffness * x * x / 2;
        return {x, v, elastic, kinetic: p.mass * v * v / 2};
      },
      readings(s) {
        return [metric("周期", period, "s"), metric("当前动能", s.kinetic, "J"),
          metric("弹性势能", s.elastic, "J"), metric("总机械能", energy, "J")];
      }
    };
  },

  "traveling-wave"(p) {
    const period = 1 / p.frequency;
    const wavelength = p.speed / p.frequency;
    return {
      duration: 3 * period, screenTime: 7, loop: true, wavelength, period,
      profile: (x, t) => p.amplitude * Math.cos(tau * (x / wavelength - p.frequency * t)),
      position(t) {
        return {phase: p.frequency * t};
      },
      readings() {
        return [metric("波长", wavelength, "m"), metric("周期", period, "s"), metric("波速", p.speed, "m/s")];
      }
    };
  },

  "standing-wave"(p) {
    const wavelength = 2 * p.length / p.mode;
    const frequency = p.speed / wavelength;
    return {
      duration: 3 / frequency, screenTime: 7, loop: true, wavelength, frequency,
      position: t => ({phase: Math.cos(tau * frequency * t)}),
      readings() {
        return [metric("频率", frequency, "Hz"), metric("波长", wavelength, "m"),
          metric("波节（含两端）", p.mode + 1, "个"), metric("波腹", p.mode, "个")];
      }
    };
  },

  doppler(p) {
    const front = p.frequency * soundSpeed / (soundSpeed - p.speed);
    const rear = p.frequency * soundSpeed / (soundSpeed + p.speed);
    return {
      duration: 2.4, screenTime: 8, waveSpeed: soundSpeed, emissionGap: 100 / p.frequency,
      sourceX: t => -170 + p.speed * t,
      position: t => ({time: t}),
      readings() {
        return [metric("声源发出频率", p.frequency, "Hz", 1), metric("前方接收频率", front, "Hz", 1),
          metric("后方接收频率", rear, "Hz", 1)];
      }
    };
  },

  interference(p) {
    const width = 8.8, height = 4.1;
    const phase = radians(p.phase);
    const k = tau / p.wavelength;
    const frequency = 2 / p.wavelength;
    const omega = tau * frequency;
    function coefficients(x, y) {
      const r1 = Math.hypot(x + p.spacing / 2, y);
      const r2 = Math.hypot(x - p.spacing / 2, y);
      const a1 = 0.75 / Math.sqrt(1 + r1);
      const a2 = 0.75 / Math.sqrt(1 + r2);
      const phi1 = -k * r1, phi2 = phase - k * r2;
      return [a1 * Math.cos(phi1) + a2 * Math.cos(phi2), a1 * Math.sin(phi1) + a2 * Math.sin(phi2)];
    }
    const columns = 102, rows = 47;
    const field = new Float32Array(columns * rows * 2);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const a = width * ((x + .5) / columns - .5);
        const b = height * ((y + .5) / rows - .5);
        field.set(coefficients(a, b), 2 * (y * columns + x));
      }
    }
    const probeY = 1.25;
    const [real, imag] = coefficients(0, probeY);
    const probeAmplitude = Math.hypot(real, imag);
    const duration = 3 / frequency;
    return {
      duration, screenTime: duration * 3, loop: true, width, height, columns, rows, field, probeY,
      position(t) {
        const cosine = Math.cos(omega * t), sine = Math.sin(omega * t);
        return {cosine, sine, displacement: real * cosine - imag * sine};
      },
      readings(s) {
        return [metric("观测点瞬时位移", s.displacement, "cm", 3), metric("观测点振幅", probeAmplitude, "cm", 3),
          metric("水波频率", frequency, "Hz")];
      }
    };
  },

  echo(p) {
    const wallTime = p.distance / p.speed;
    const returnTime = 2 * wallTime;
    return {
      duration: returnTime * 1.15, screenTime: 6.5, wallTime, returnTime,
      position(t) {
        return {radius: p.speed * t, reflected: t >= wallTime, returned: t >= returnTime};
      },
      readings(s) {
        const state = s.returned ? "接收到回声" : s.reflected ? "声波往回传播" : "声波向墙传播";
        return [metric("当前阶段", state), metric("往返时间", returnTime, "s", 3),
          metric("测得距离", s.returned ? p.speed * returnTime / 2 : "等待回声", s.returned ? "m" : "")];
      }
    };
  },

  mirror(p) {
    return {
      duration: 1, screenTime: 3.5, loop: true, illustration: true, incident: radians(p.angle),
      position: t => ({phase: t}),
      readings() {
        return [metric("入射角（相对法线）", p.angle, "°"), metric("反射角（相对法线）", p.angle, "°")];
      }
    };
  },

  refraction(p) {
    const incident = radians(p.angle);
    const sine = p.first * Math.sin(incident) / p.second;
    const total = sine > 1 + 1e-12;
    const refracted = total ? null : Math.asin(clamp(sine, 0, 1));
    const critical = p.first > p.second ? Math.asin(p.second / p.first) * 180 / Math.PI : null;
    return {
      duration: 1, screenTime: 4, loop: true, illustration: true, incident, refracted, total,
      position: t => ({phase: t}),
      readings() {
        return [metric("折射角", total ? "全反射" : refracted * 180 / Math.PI, total ? "" : "°", 1),
          metric("临界角", critical === null ? "无" : critical, critical === null ? "" : "°", 1),
          metric("透射侧光速相对入射侧", p.first / p.second, "倍")];
      }
    };
  },

  lens(p) {
    const atFocus = p.object === p.focal;
    const image = atFocus ? null : p.focal * p.object / (p.object - p.focal);
    const magnification = atFocus ? null : -image / p.object;
    const kind = atFocus ? "出射平行" : (image > 0 ? "倒立实像" : "正立虚像");
    return {
      duration: 1, screenTime: 4, loop: true, illustration: true, image, magnification,
      position: t => ({phase: t}),
      readings() {
        return [metric("成像状态", kind), metric("带符号的像距", atFocus ? "无有限像距" : image, atFocus ? "" : "cm"),
          metric("放大倍数（大小比）", atFocus ? "—" : Math.abs(magnification))];
      }
    };
  },

  prism(p) {
    const apex = radians(44);
    const incident = radians(p.angle);
    const wavelengths = [
      [0.68, "#ff6b70"], [0.62, "#ff9c54"], [0.58, "#ffe078"], [0.53, "#8cea9c"],
      [0.49, "#75e0ee"], [0.45, "#83aaff"], [0.405, "#c091ff"]
    ];
    const rays = wavelengths.map(([wavelength, color]) => {
      const index = 1.489 + 0.0065 * p.dispersion / wavelength ** 2;
      const first = Math.asin(Math.sin(incident) / index);
      const exit = Math.asin(index * Math.sin(apex - first));
      return {color, internal: apex / 2 - first, outgoing: exit - apex / 2, deviation: incident + exit - apex};
    });
    return {
      duration: 1, screenTime: 4.8, loop: true, illustration: true, apex, incoming: apex / 2 - incident, rays,
      position: t => ({phase: t}),
      readings() {
        const red = rays[0].deviation * 180 / Math.PI, violet = rays.at(-1).deviation * 180 / Math.PI;
        return [metric("红光总偏折", red, "°", 1), metric("紫光总偏折", violet, "°", 1),
          metric("红紫光张角", violet - red, "°", 1)];
      }
    };
  },

  circuit(p) {
    const series = p.mode === "series";
    const resistance = series ? p.first + p.second : p.first * p.second / (p.first + p.second);
    const total = p.voltage / resistance;
    const first = series ? total : p.voltage / p.first;
    const second = series ? total : p.voltage / p.second;
    return {
      duration: 8, screenTime: 8, loop: true, illustration: true, series, total, first, second,
      position: t => ({time: t}),
      readings() {
        return [metric("等效电阻", resistance, "Ω"), metric("总电流", total, "A"),
          metric("电阻一", formatNumber(first) + " A · " + formatNumber(first * p.first) + " V"),
          metric("电阻二", formatNumber(second) + " A · " + formatNumber(second * p.second) + " V")];
      }
    };
  },

  induction(p) {
    const rate = tau * p.frequency;
    const width = 0.12;
    return {
      duration: p.frequency === 0 ? 2 : 1 / p.frequency,
      screenTime: p.frequency === 0 ? 5 : 5 / (0.55 + p.frequency), loop: true,
      position(t) {
        const x = p.frequency === 0 ? -p.amplitude / 4 : -p.amplitude * Math.cos(rate * t);
        const velocity = p.amplitude * rate * Math.sin(rate * t);
        const flux = 0.002 * Math.exp(-0.5 * (x / width) ** 2);
        return {x, velocity, flux, emf: p.turns * flux * x * velocity / width ** 2};
      },
      readings(s) {
        return [metric("单匝磁通", 1000 * s.flux, "mWb", 3), metric("磁铁速度（带方向）", s.velocity, "m/s"),
          metric("感应电动势（带方向）", s.emf, "V", 3)];
      }
    };
  },

  "magnetic-force"(p) {
    const effectiveLength = 0.2;
    const angle = radians(p.angle);
    const signed = -p.current * p.field * effectiveLength * Math.sin(angle);
    const direction = Math.abs(signed) < 1e-10 ? 0 : Math.sign(signed);
    return {
      duration: 5, screenTime: 5, loop: true, illustration: true, angle, effectiveLength, direction,
      position: t => ({time: t}),
      readings() {
        return [metric("磁场力", Math.abs(signed), "N", 3),
          metric("受力方向", direction === 0 ? "无磁场力" : direction > 0 ? "垂直图面向外" : "垂直图面向内")];
      }
    };
  },

  "charged-particle"(p) {
    const specificCharge = 1.7588e11;
    const speed = 1000 * p.speed;
    const omega = (p.sign === "positive" ? -1 : 1) * specificCharge * p.field / 1000;
    const radius = omega === 0 ? null : speed / Math.abs(omega);
    const duration = omega === 0 ? 6e-8 : Math.min(tau / Math.abs(omega), 6e-8);
    return {
      duration, screenTime: 6.5, timeScale: 1e9, timeUnit: "ns", radius, omega,
      position(t) {
        const angle = omega * t;
        if (omega === 0) return {x: speed * t, y: 0, angle};
        return {x: speed * Math.sin(angle) / omega, y: speed * (1 - Math.cos(angle)) / omega, angle};
      },
      readings() {
        const path = p.field === 0 ? "直线" : omega > 0 ? "逆时针偏转" : "顺时针偏转";
        return [metric("轨迹", path), metric("曲率半径", radius === null ? "—" : radius * 100, radius === null ? "" : "cm"),
          metric("粒子速率", p.speed, "km/s")];
      }
    };
  },

  generator(p) {
    const fluxPeak = 0.04 * p.field;
    const omega = tau * p.frequency;
    const peak = p.turns * fluxPeak * omega;
    const period = 1 / p.frequency;
    const duration = 2 * period;
    return {
      duration, screenTime: duration * 2.1, loop: true, peak, period,
      position(t) {
        const angle = omega * t;
        return {angle, flux: fluxPeak * Math.cos(angle), emf: peak * Math.sin(angle)};
      },
      readings(s) {
        return [metric("单匝磁通", 1000 * s.flux, "mWb"), metric("瞬时电动势", s.emf, "V"),
          metric("电动势峰值", peak, "V"), metric("周期", period, "s")];
      }
    };
  },

  heating(p) {
    const boilingTime = p.mass * waterHeatCapacity * (100 - p.temperature) / p.power;
    const duration = boilingTime + 0.09 * p.mass * vaporizationHeat / p.power;
    return {
      duration, screenTime: 10, boilingTime,
      position(t) {
        const temperature = Math.min(100, p.temperature + p.power * t / (p.mass * waterHeatCapacity));
        const vapor = Math.max(0, p.power * (t - boilingTime) / vaporizationHeat);
        return {temperature, vapor, boiling: t >= boilingTime};
      },
      readings(s, t) {
        return [metric("当前水温", s.temperature, "°C", 1), metric("预计沸腾时间", boilingTime / 60, "min"),
          metric("已汽化水量", s.vapor * 1000, "g", 1), metric("累计供热", p.power * t / 1000, "kJ", 1)];
      }
    };
  },

  gas(p) {
    const reference = 100;
    const pressure = reference / p.volume;
    return {
      duration: 10, screenTime: 10, loop: true, illustration: true, pressure, reference,
      position: t => ({time: t}),
      readings() {
        return [metric("当前体积", p.volume, "L"), metric("当前压强", pressure, "kPa", 1),
          metric("压强相对参考状态", pressure / reference, "倍")];
      }
    };
  },

  balloon(p) {
    const ambient = 1.2, outerTemperature = 293.15, startHeight = 8;
    const density = ambient * outerTemperature / (p.temperature + 273.15);
    const lift = ((ambient - density) * p.volume - p.load) * gravity;
    const acceleration = lift / (p.load + density * p.volume);
    const duration = 13;
    const damping = 0.56;
    const possible = ambient * p.volume > p.load;
    const threshold = possible ? outerTemperature / (1 - p.load / (ambient * p.volume)) - 273.15 : null;
    function position(t) {
      const fraction = -Math.expm1(-damping * t);
      const speed = acceleration * fraction / damping;
      const height = startHeight + (acceleration / damping) * (t - fraction / damping);
      return {height: Math.max(0, height), speed: height > 0 ? speed : 0, grounded: height <= 0};
    }
    return {
      duration, screenTime: 8, startHeight, maxHeight: Math.max(24, position(duration).height * 1.09), lift, position,
      readings(s) {
        return [metric("气囊内空气密度", density, "kg/m³", 3), metric("释放时竖直合力", lift / 1000, "kN", 3),
          metric("离地高度", s.height, "m"), metric("开始上升的温度门槛", threshold ?? "超过可承载质量", threshold === null ? "" : "°C", 1)];
      }
    };
  },

  "heat-exchange"(p) {
    const mass = p.hotMass + p.coldMass;
    const equilibrium = (p.hotMass * p.hot + p.coldMass * p.cold) / mass;
    const conductance = 150;
    const timeConstant = waterHeatCapacity * p.hotMass * p.coldMass / (conductance * mass);
    return {
      duration: 6 * timeConstant, screenTime: 10, equilibrium,
      position(t) {
        const remaining = Math.exp(-t / timeConstant);
        const hot = equilibrium + (p.hot - equilibrium) * remaining;
        const cold = equilibrium + (p.cold - equilibrium) * remaining;
        return {hot, cold, flow: conductance * (hot - cold)};
      },
      readings(s) {
        return [metric("热物体温度", s.hot, "°C", 1), metric("冷物体温度", s.cold, "°C", 1),
          metric("平衡温度", equilibrium, "°C", 1), metric("当前传热速率", s.flow, "W", 1)];
      }
    };
  }
};

export function physicsModel(id, params) {
  if (!Object.hasOwn(models, id)) throw new RangeError("Unknown physics experiment");
  return models[id](params);
}
