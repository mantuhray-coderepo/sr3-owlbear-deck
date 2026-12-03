export function getWoundModifier(boxes) {
  const n = Number(boxes) || 0;
  if (n >= 10) return null; // Incapacitated / Down
  if (n >= 6) return 3;     // Serious (+3 TN / -3 Init)
  if (n >= 3) return 2;     // Moderate (+2 TN / -2 Init)
  if (n >= 1) return 1;     // Light (+1 TN / -1 Init)
  return 0;
}

/**
 * Applies SR3 Condition Monitor damage with Stun-to-Physical spillover
 * and Physical Overflow tracking beyond 10 boxes.
 */
export function applyConditionDamage(currentCondition = {}, track = 'physical', boxes = 0) {
  let physical = Math.max(0, Number(currentCondition.physical) || 0);
  let stun = Math.max(0, Number(currentCondition.stun) || 0);
  let persona = Math.max(0, Number(currentCondition.persona) || 0);
  let physicalOverflow = Math.max(0, Number(currentCondition.physicalOverflow) || 0);
  const amount = Math.max(0, Number(boxes) || 0);

  if (track === 'persona') {
    persona = Math.min(10, persona + amount);
    return { physical, stun, persona, physicalOverflow };
  }

  if (track === 'stun') {
    const totalStun = stun + amount;
    if (totalStun <= 10) {
      stun = totalStun;
    } else {
      stun = 10;
      const spillover = totalStun - 10;
      const totalPhys = physical + spillover;
      if (totalPhys <= 10) {
        physical = totalPhys;
      } else {
        physical = 10;
        physicalOverflow += totalPhys - 10;
      }
    }
    return { physical, stun, persona, physicalOverflow };
  }

  // Physical track
  const totalPhys = physical + amount;
  if (totalPhys <= 10) {
    physical = totalPhys;
  } else {
    physical = 10;
    physicalOverflow += totalPhys - 10;
  }
  return { physical, stun, persona, physicalOverflow };
}
