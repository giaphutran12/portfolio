export function agedBy<Mortal extends { age: number }>(
  mortals: readonly Mortal[],
  seconds: number,
  lifeOf: (mortal: Mortal) => number
): Mortal[] {
  for (const mortal of mortals) mortal.age += seconds
  return mortals.filter((mortal) => mortal.age < lifeOf(mortal))
}
