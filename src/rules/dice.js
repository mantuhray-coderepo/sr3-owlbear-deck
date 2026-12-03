/**
 * Evaluates a set of resolved SR3 die totals against a Target Number.
 * Handles minimum TN 2 floor, Rule of One (all 1s = glitch), and Open Tests.
 */
export function evaluateSR3Dice(diceValues, {
  baseTn = 4,
  tnModifier = 0,
  testType = 'success',
  label = 'Skill Test'
} = {}) {
  const rawTn = Number(baseTn) + Number(tnModifier);
  const effectiveTn = Math.max(2, rawTn);
  const count = diceValues.length;

  const onesCount = diceValues.filter((v) => v === 1).length;
  const isGlitch = count > 0 && onesCount === count;
  const highestDie = count > 0 ? Math.max(...diceValues) : 0;
  const sumTotal = diceValues.reduce((acc, v) => acc + v, 0);

  let successes = 0;
  if (testType === 'success') {
    successes = isGlitch
      ? 0
      : diceValues.filter((v) => v >= effectiveTn).length;
  } else if (testType === 'open') {
    // SR3 Open Test: highest single die minus TN modifier (min 0)
    successes = isGlitch ? 0 : Math.max(0, highestDie - Number(tnModifier));
  } else if (testType === 'initiative') {
    // SR3 Initiative: xD6 sum + Reaction base (baseTn) + any flat initiative modifier (tnModifier)
    successes = sumTotal + Number(baseTn) + Number(tnModifier);
  }

  return {
    label,
    testType,
    diceCount: count,
    baseTn: Number(baseTn),
    tnModifier: Number(tnModifier),
    effectiveTn,
    dice: diceValues,
    successes,
    highestDie,
    sumTotal,
    isGlitch
  };
}

/**
 * Local Text Console RNG roller implementing SR3 Rule of Six (compounding 6s).
 */
export function rollConsoleSR3({
  diceCount = 1,
  baseTn = 4,
  tnModifier = 0,
  testType = 'success',
  ruleOfSix = true,
  label = 'Skill Test'
} = {}) {
  const count = Math.max(1, Math.min(100, Number(diceCount) || 1));
  const explode = testType === 'initiative' ? false : Boolean(ruleOfSix);
  const diceValues = [];

  for (let i = 0; i < count; i++) {
    let roll = Math.floor(Math.random() * 6) + 1;
    let total = roll;
    while (explode && roll === 6) {
      roll = Math.floor(Math.random() * 6) + 1;
      total += roll;
    }
    diceValues.push(total);
  }

  return evaluateSR3Dice(diceValues, { baseTn, tnModifier, testType, label });
}
