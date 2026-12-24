'use strict'

const spies = require('./spies.js')
const { isConflictProtected } = require('./shieldWall.js')

/**
 * Troops, sandworms, and dreadnoughts are units. Any deploy-to-Conflict path
 * that should count toward "deploy N+ units this turn" plot triggers must go
 * through here.
 */
function recordUnitsDeployed(game, player, count) {
  if (!game.state.turnTracking || count <= 0) {
    return
  }
  game.state.turnTracking.unitsDeployedThisTurn =
    (game.state.turnTracking.unitsDeployedThisTurn || 0) + count
  checkDistractionTrigger(game, player)
  checkDiversionTrigger(game, player)
}

function recordTroopsDeployed(game, count) {
  if (!game.state.turnTracking || count <= 0) {
    return
  }
  game.state.turnTracking.troopsDeployedThisTurn =
    (game.state.turnTracking.troopsDeployedThisTurn || 0) + count
}

function deployToConflict(game, player, count) {
  if (count <= 0) {
    return
  }

  const conflict = game.state.conflict
  conflict.deployedTroops[player.name] = (conflict.deployedTroops[player.name] || 0) + count
  recordUnitsDeployed(game, player, count)
  recordTroopsDeployed(game, count)
}

/**
 * Summon/deploy sandworms directly to the Conflict (never garrison).
 * Counts toward unitsDeployedThisTurn — sandworms are units.
 * Returns the number deployed, or false when the Shield Wall blocks the summon.
 * Callers that offer a choice must filter that option first; this is the
 * backstop for a direct summon.
 */
function deploySandworms(game, player, count) {
  if (count <= 0) {
    return 0
  }
  if (isConflictProtected(game)) {
    return false
  }

  const conflict = game.state.conflict
  conflict.deployedSandworms[player.name] =
    (conflict.deployedSandworms[player.name] || 0) + count
  recordUnitsDeployed(game, player, count)
  return count
}

/**
 * Deploy troops from the player's garrison to the Conflict.
 * Count must already be chosen by the caller (choice UI stays at call sites).
 * Returns the number of troops actually deployed.
 */
function deployDreadnoughtsFromGarrison(game, player, count, opts = {}) {
  if (count <= 0) {
    return 0
  }
  const actual = Math.min(count, player.dreadnoughtsInGarrison)
  if (actual <= 0) {
    return 0
  }
  player.decrementCounter('dreadnoughtsInGarrison', actual, { silent: true })
  player.incrementCounter('dreadnoughtsInConflict', actual, { silent: true })
  recordUnitsDeployed(game, player, actual)
  if (!opts.silent) {
    game.log.add({
      template: '{player} deploys {count} dreadnought(s) to the Conflict',
      args: { player, count: actual },
    })
  }
  return actual
}

function deployFromGarrison(game, player, count, opts = {}) {
  if (count <= 0) {
    return 0
  }

  const actual = Math.min(count, player.troopsInGarrison)
  if (actual <= 0) {
    return 0
  }

  player.decrementCounter('troopsInGarrison', actual, { silent: true })
  deployToConflict(game, player, actual)
  if (!opts.silent) {
    game.log.add({
      template: '{player} deploys {count} troop(s) to the Conflict',
      args: { player, count: actual },
    })
  }
  return actual
}

/**
 * Recruit troops from supply.
 * Default destination is garrison; pass { to: 'conflict' } to deploy directly
 * (e.g. Sardaukar Coordination, Treachery).
 * Returns the number of troops actually recruited.
 */
function recruitTroops(game, player, count, opts = {}) {
  if (count <= 0) {
    return 0
  }

  const to = opts.to || 'garrison'
  const supply = player.troopsInSupply
  const actual = Math.min(count, supply)
  if (supply < count) {
    game.log.add({
      template: '{player} would recruit {amount} troop(s), but only has {supply} troop(s) in their supply',
      args: { player, amount: count, supply },
    })
  }
  if (actual <= 0) {
    return 0
  }

  player.decrementCounter('troopsInSupply', actual, { silent: true })
  if (to === 'conflict') {
    deployToConflict(game, player, actual)
    if (!opts.silent) {
      game.log.add({
        template: '{player} recruits {amount} troop(s) to Conflict',
        args: { player, amount: actual },
      })
    }
  }
  else {
    player.incrementCounter('troopsInGarrison', actual, { silent: true })
    if (!opts.silent) {
      game.log.add({
        template: '{player} recruits {amount} troop(s)',
        args: { player, amount: actual },
      })
    }
  }
  return actual
}

/**
 * Retreat troops from the Conflict to the player's garrison.
 * Distinct from losing troops (which returns them to supply).
 * Returns the number of troops actually retreated.
 *
 * Future: Chani Tactician should hook here and in loseTroops({ from: 'conflict' }).
 */
function retreatTroops(game, player, count, opts = {}) {
  if (count <= 0) {
    return 0
  }

  const conflict = game.state.conflict
  const deployed = conflict.deployedTroops[player.name] || 0
  const actual = Math.min(count, deployed)
  if (actual <= 0) {
    return 0
  }

  conflict.deployedTroops[player.name] = deployed - actual
  player.incrementCounter('troopsInGarrison', actual, { silent: true })
  if (!opts.silent) {
    game.log.add({
      template: '{player} retreats {count} troop(s)',
      args: { player, count: actual },
    })
  }
  return actual
}

/**
 * Retreat dreadnoughts from the Conflict to the player's garrison.
 * Returns the number of dreadnoughts actually retreated.
 */
function retreatDreadnoughts(game, player, count, opts = {}) {
  if (count <= 0) {
    return 0
  }

  const actual = Math.min(count, player.dreadnoughtsInConflict || 0)
  if (actual <= 0) {
    return 0
  }

  player.decrementCounter('dreadnoughtsInConflict', actual, { silent: true })
  player.incrementCounter('dreadnoughtsInGarrison', actual, { silent: true })
  if (!opts.silent) {
    game.log.add({
      template: '{player} retreats {count} dreadnought(s)',
      args: { player, count: actual },
    })
  }
  return actual
}

/**
 * Retreat sandworms from the Conflict. Sandworms never enter a garrison,
 * so they leave the fight entirely.
 * Returns the number of sandworms actually retreated.
 */
function retreatSandworms(game, player, count, opts = {}) {
  if (count <= 0) {
    return 0
  }

  const conflict = game.state.conflict
  const deployed = conflict.deployedSandworms[player.name] || 0
  const actual = Math.min(count, deployed)
  if (actual <= 0) {
    return 0
  }

  conflict.deployedSandworms[player.name] = deployed - actual
  if (!opts.silent) {
    game.log.add({
      template: '{player} retreats {count} sandworm(s)',
      args: { player, count: actual },
    })
  }
  return actual
}

const RETREAT_KIND_OPTIONS = {
  troop: { id: 'retreat-troop', title: 'Retreat a troop' },
  dreadnought: { id: 'retreat-dreadnought', title: 'Retreat a dreadnought' },
  sandworm: { id: 'retreat-sandworm', title: 'Retreat a sandworm' },
}

/**
 * Ask which unit type retreats when more than one type is in the Conflict.
 * Option ids must not match card ids: the Dune UI treats a bare id such as
 * "dreadnought" as that contract card.
 */
function chooseRetreatKind(game, chooser, owner, title) {
  const kinds = require('./units.js').unitKindsInConflict(game, owner)
  if (kinds.length === 0) {
    return null
  }
  if (kinds.length === 1) {
    return kinds[0]
  }

  const [choice] = game.actions.choose(chooser, kinds.map(kind =>
    game.actions.option(RETREAT_KIND_OPTIONS[kind])
  ), { title })
  const picked = kinds.find(kind => RETREAT_KIND_OPTIONS[kind].id === choice.id)
  return picked || kinds[0]
}

function retreatUnit(game, player, kind, opts = {}) {
  if (kind === 'dreadnought') {
    return retreatDreadnoughts(game, player, 1, opts)
  }
  if (kind === 'sandworm') {
    return retreatSandworms(game, player, 1, opts)
  }
  return retreatTroops(game, player, 1, opts)
}

/**
 * Lose troops, returning them to supply.
 * from: 'garrison' (default) or 'conflict'.
 * Distinct from retreat (which returns Conflict troops to garrison).
 * Returns the number of troops actually lost.
 *
 * Future: Chani Tactician should hook loseTroops({ from: 'conflict' })
 * alongside retreatTroops.
 */
function loseTroops(game, player, count, opts = {}) {
  if (count <= 0) {
    return 0
  }

  const from = opts.from || 'garrison'
  let actual = 0

  if (from === 'conflict') {
    const conflict = game.state.conflict
    const deployed = conflict.deployedTroops[player.name] || 0
    actual = Math.min(count, deployed)
    if (actual <= 0) {
      return 0
    }
    conflict.deployedTroops[player.name] = deployed - actual
  }
  else {
    actual = Math.min(count, player.troopsInGarrison)
    if (actual <= 0) {
      return 0
    }
    player.decrementCounter('troopsInGarrison', actual, { silent: true })
  }

  player.incrementCounter('troopsInSupply', actual, { silent: true })
  if (!opts.silent) {
    game.log.add({
      template: '{player} loses {count} troop(s)',
      args: { player, count: actual },
    })
  }
  return actual
}

function checkDistractionTrigger(game, player) {
  const tt = game.state.turnTracking
  if (!tt?.distractionArmed || tt.distractionFired) {
    return
  }
  if ((tt.unitsDeployedThisTurn || 0) < 3) {
    return
  }
  if (player.spiesInSupply <= 0) {
    tt.distractionFired = true
    return
  }

  tt.distractionFired = true
  game.log.add({
    template: '{player} triggers Distraction: +1 Spy (may co-locate)',
    args: { player },
  })
  spies.placeSpy(game, player, { allowOccupied: true })
}

function checkDiversionTrigger(game, player) {
  const tt = game.state.turnTracking
  if (!tt?.diversionArmed || tt.diversionFired) {
    return
  }
  if ((tt.unitsDeployedThisTurn || 0) < 4) {
    return
  }

  tt.diversionFired = true
  require('./shipping.js').moveFreighter(game, player, 1)
}

module.exports = {
  deployToConflict,
  deploySandworms,
  deployFromGarrison,
  deployDreadnoughtsFromGarrison,
  recruitTroops,
  retreatTroops,
  retreatDreadnoughts,
  retreatSandworms,
  chooseRetreatKind,
  retreatUnit,
  loseTroops,
  checkDistractionTrigger,
  checkDiversionTrigger,
}
