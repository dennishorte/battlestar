// A unit in the conflict is a troop, a sandworm, or a dreadnought.
// A dreadnought still in the garrison is not in the conflict.
// Retreat effects that say "unit" can move any of those three.
// A retreated sandworm leaves the Conflict; it never enters a garrison.

function counts(game, player) {
  const name = player.name
  return {
    troops: game.state.conflict?.deployedTroops?.[name] || 0,
    sandworms: game.state.conflict?.deployedSandworms?.[name] || 0,
    dreadnoughts: player.dreadnoughtsInConflict || 0,
  }
}

function hasUnitInConflict(game, player) {
  const c = counts(game, player)
  return (c.troops + c.sandworms + c.dreadnoughts) > 0
}

function retreatableCount(game, player) {
  const c = counts(game, player)
  return c.troops + c.dreadnoughts + c.sandworms
}

function unitKindsInConflict(game, player) {
  const c = counts(game, player)
  const kinds = []
  if (c.troops > 0) {
    kinds.push('troop')
  }
  if (c.dreadnoughts > 0) {
    kinds.push('dreadnought')
  }
  if (c.sandworms > 0) {
    kinds.push('sandworm')
  }
  return kinds
}

function garrisonedCount(player) {
  return (player.troopsInGarrison || 0) + (player.dreadnoughtsInGarrison || 0)
}

function typesInConflict(game, player) {
  const c = counts(game, player)
  return (c.troops > 0 ? 1 : 0)
    + (c.sandworms > 0 ? 1 : 0)
    + (c.dreadnoughts > 0 ? 1 : 0)
}

function dreadnoughtsAreFour(game, player) {
  return game.state.leaders?.[player.name]?.name === 'Prince Rhombur Vernius'
}

function dreadnoughtStrength(game, player) {
  const ships = player.dreadnoughtsInConflict || 0
  if (ships <= 0) {
    return 0
  }
  return ships * (dreadnoughtsAreFour(game, player) ? 4 : 3)
}

module.exports = {
  counts,
  hasUnitInConflict,
  retreatableCount,
  unitKindsInConflict,
  garrisonedCount,
  typesInConflict,
  dreadnoughtStrength,
}
