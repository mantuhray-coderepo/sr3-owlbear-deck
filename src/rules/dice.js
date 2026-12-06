/**
 * Cryptographically-backed SR3 dice roller (crypto.getRandomValues).
 * Implements Rule of Six (exploding 6s), Rule of One (Critical Glitch),
 * Success Tests, Open Tests, and non-exploding Initiative rolls.
 */
function rollSingleD6() {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return (buf[0] % 6) + 1;
  }
  return Math.floor(Math.random() * 6) + 1;
}

export function rollSR3Die(explode = true) {
  let total = 0;
  let roll = rollSingleD6();
  total += roll;

  if (explode) {
    while (roll === 6) {
      roll = rollSingleD6();
      total += roll;
    }
  }
  return total;
}

export function evaluateSR3Dice(diceValues, {
  baseTn = 4,
  tnModifier = 0,
  testType = 'success',
  label = 'Skill Test'
} = {}) {
  const dice = Array.isArray(diceValues) && diceValues.length > 0 ? diceValues : [1];
  const diceCount = dice.length;
  const rawTn = Number(baseTn) + Number(tnModifier);
  const effectiveTn = testType === 'initiative' ? rawTn : Math.max(2, rawTn);

  const isGlitch = dice.every((val) => val === 1);
  const highestDie = Math.max(...dice);
  const sumTotal = dice.reduce((acc, v) => acc + v, 0);

  let successes = 0;
  if (testType === 'initiative') {
    successes = sumTotal + effectiveTn;
  } else if (testType === 'open') {
    successes = isGlitch ? 0 : Math.max(1, highestDie + Number(tnModifier));
  } else {
    successes = isGlitch ? 0 : dice.filter((val) => val >= effectiveTn).length;
  }

  return {
    id: `roll_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    label: String(label || 'Test'),
    testType,
    diceCount,
    baseTn: Number(baseTn),
    tnModifier: Number(tnModifier),
    effectiveTn,
    dice,
    successes,
    highestDie,
    sumTotal,
    isGlitch
  };
}

export function rollConsoleSR3({
  diceCount = 1,
  baseTn = 4,
  tnModifier = 0,
  testType = 'success',
  ruleOfSix = true,
  label = 'Skill Test'
} = {}) {
  const count = Math.max(1, Math.min(100, Number(diceCount) || 1));
  const shouldExplode = testType === 'initiative' ? false : Boolean(ruleOfSix);
  const dice = [];

  for (let i = 0; i < count; i++) {
    dice.push(rollSR3Die(shouldExplode));
  }

  return evaluateSR3Dice(dice, { baseTn, tnModifier, testType, label });
}
