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
