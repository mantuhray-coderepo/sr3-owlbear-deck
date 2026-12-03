export function getWoundModifier(boxesMarked) {
  if (boxesMarked >= 10) return null; // Incapacitated / Down
  if (boxesMarked >= 6) return 3;     // Serious (+3 TN)
  if (boxesMarked >= 3) return 2;     // Moderate (+2 TN)
  if (boxesMarked >= 1) return 1;     // Light (+1 TN)
  return 0;
}

export function getConditionLabel(boxesMarked) {
  if (boxesMarked >= 10) return 'Deadly (Down)';
  if (boxesMarked >= 6) return 'Serious (+3)';
  if (boxesMarked >= 3) return 'Moderate (+2)';
  if (boxesMarked >= 1) return 'Light (+1)';
  return 'Uninjured';
}
