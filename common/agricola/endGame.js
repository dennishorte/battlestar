const { Agricola } = require('./agricola')

// Goods a start-of-scoring card can hand out. Scoring reads these, then the
// preview puts them back so the player cannot spend them during the game.
const SCORING_SUPPLY = ['food', 'wood', 'clay', 'stone', 'reed', 'grain', 'vegetables', 'beggingCards', 'bonusPoints']

function saveScoringSupply(player) {
  const resources = {}
  for (const type of SCORING_SUPPLY) {
    resources[type] = player[type]
  }
  return {
    player,
    resources,
    bonusPointsLog: { ...(player._bonusPointsLog || {}) },
    resourcesGainedThisRound: player.resourcesGainedThisRound
      ? { ...player.resourcesGainedThisRound }
      : player.resourcesGainedThisRound,
  }
}

function restoreScoringSupply(snap) {
  for (const [type, value] of Object.entries(snap.resources)) {
    snap.player.setResource(type, value)
  }
  snap.player._bonusPointsLog = snap.bonusPointsLog
  snap.player.resourcesGainedThisRound = snap.resourcesGainedThisRound
}

Agricola.prototype._hasStartOfScoringHook = function() {
  for (const player of this.players.all()) {
    if (this.getPlayerActiveCards(player).some(card => card.hasHook('onStartScoring'))) {
      return true
    }
  }
  return false
}

// Run onStartScoring, then fn, then put the supply back. The score total
// includes the goods. The player's supply does not, until commitStartOfScoring.
Agricola.prototype.withStartOfScoring = function(fn) {
  if (this._startOfScoringApplied || this._startOfScoringDepth > 0) {
    return fn()
  }
  if (!this._hasStartOfScoringHook()) {
    return fn()
  }

  this._startOfScoringDepth = 1
  const saved = this.players.all().map(saveScoringSupply)
  const logLength = this.log._log.length
  const indent = this.log._indent
  try {
    this.callCardHook('onStartScoring')
    return fn()
  }
  finally {
    for (const snap of saved) {
      restoreScoringSupply(snap)
    }
    this.log._log.length = logLength
    this.log._indent = indent
    this._startOfScoringDepth = 0
  }
}

// Give the goods for real, once, before any score is added up.
Agricola.prototype.commitStartOfScoring = function() {
  if (this._startOfScoringApplied) {
    return
  }
  const hasHook = this._hasStartOfScoringHook()
  // Set this first so a score check inside the hook does not grant the goods
  // a second time and then take them back.
  this._startOfScoringApplied = true
  if (!hasHook) {
    return
  }

  const income = this.players.all().map(player => ({
    player,
    resourcesGainedThisRound: player.resourcesGainedThisRound
      ? { ...player.resourcesGainedThisRound }
      : player.resourcesGainedThisRound,
  }))
  this.callCardHook('onStartScoring')
  // These goods are not income from the round.
  for (const snap of income) {
    snap.player.resourcesGainedThisRound = snap.resourcesGainedThisRound
  }
}

Agricola.prototype.endGame = function() {
  this.log.add({ template: '=== Game Over ===' })
  this.commitStartOfScoring()
  this.log.add({ template: 'Calculating final scores' })
  this.log.indent()

  // Process getEndGamePointsAllPlayers hooks (comparative scoring cards)
  for (const player of this.players.all()) {
    const cards = this.getPlayerActiveCards(player)
    for (const card of cards) {
      if (card.hasHook('getEndGamePointsAllPlayers')) {
        const bonuses = card.callHook('getEndGamePointsAllPlayers', this)
        if (bonuses) {
          for (const [playerName, points] of Object.entries(bonuses)) {
            const p = this.players.byName(playerName)
            if (p && points) {
              p.addBonusPoints(points, card.name)
            }
          }
        }
      }
    }
  }
  for (const player of this.players.all()) {
    player._endGameAllPlayersBonusApplied = true
  }

  // Prompt animal reorganization for players with cards that score based on arrangement
  for (const player of this.players.all()) {
    const cards = this.getPlayerActiveCards(player)
    const needsReorg = cards.some(c =>
      c.definition.requiresAnimalArrangement && c.hasHook('getEndGamePoints')
    )
    if (needsReorg) {
      this.actions.promptAnimalReorganization(player)
    }
  }

  // Commit end-game resource→VP exchanges (auto-optimized).
  // Must run before getScoreBreakdown so deducted resources aren't available
  // for other end-game calculations (tie-breaker by building resources).
  for (const player of this.players.all()) {
    const exchange = player.computeEndGameExchanges()
    for (const [resource, amount] of Object.entries(exchange.spent)) {
      player.removeResource(resource, amount)
    }
    for (const entry of exchange.perCard) {
      player.addBonusPoints(entry.vp, entry.cardName)
      this.log.add({
        template: `{player} spends ${entry.cost} ${entry.resource} on ${entry.cardName} for +${entry.vp} bonus ${entry.vp === 1 ? 'point' : 'points'}`,
        args: { player },
      })
    }
    player._endGameExchangeApplied = true
  }

  // Collect scores and remaining resources for all players
  const playerResults = []

  for (const player of this.players.all()) {
    const breakdown = player.getScoreBreakdown()
    const buildingResources = player.getBuildingResourcesCount()

    this.log.add({
      template: `{player}: ${breakdown.total} points`,
      args: { player },
    })

    playerResults.push({
      player,
      score: breakdown.total,
      buildingResources,
    })
  }

  this.log.outdent()

  // Determine winner with tie-breaker
  // Revised Edition: Tie-breaker is building resources (wood + clay + reed + stone) remaining in supply
  playerResults.sort((a, b) => {
    // First compare by score (higher is better)
    if (b.score !== a.score) {
      return b.score - a.score
    }
    // Tie-breaker: more building resources wins
    return b.buildingResources - a.buildingResources
  })

  const winner = playerResults[0]

  // Players tied at the top score (before applying tie-breaker)
  const tiedOnScore = playerResults.filter(p => p.score === winner.score)
  // Players still tied after the building-resources tie-breaker
  const tiedPlayers = tiedOnScore.filter(
    p => p.buildingResources === winner.buildingResources
  )

  // Finalize stats before game ends
  this._finalizeStats(playerResults)

  if (tiedOnScore.length > 1) {
    // There is a score tie — explain who's involved and how it's broken
    const tiedNames = tiedOnScore.map(p => p.player.name).join(', ')
    this.log.add({
      template: `Score tie at ${winner.score} points between ${tiedNames} — tie-breaker is building resources remaining (wood + clay + reed + stone)`,
    })
    for (const p of tiedOnScore) {
      this.log.add({
        template: `{player}: ${p.buildingResources} building resources`,
        args: { player: p.player },
      })
    }
  }

  if (tiedPlayers.length > 1) {
    const names = tiedPlayers.map(p => p.player.name).join(' and ')
    this.log.add({ template: `Tie cannot be broken — ${names} share the win` })
    this.youAllWin(tiedPlayers.map(p => p.player), 'tied for highest score')
  }
  else if (tiedOnScore.length > 1) {
    // Won by tie-breaker
    this.log.add({
      template: '{player} wins the tie-breaker with {resources} building resources',
      args: { player: winner.player, resources: winner.buildingResources },
    })
    this.youWin(winner.player, 'tie-breaker (more building resources)')
  }
  else {
    this.youWin(winner.player, 'highest score')
  }
}

Agricola.prototype._finalizeStats = function(playerResults) {
  for (const result of playerResults) {
    const playerStats = this.stats.players[result.player.name]
    if (playerStats) {
      playerStats.score = result.score

      // Calculate unplayed cards (drafted but not played)
      const draftedSet = new Set(playerStats.drafted)
      const playedSet = new Set(playerStats.played)
      playerStats.unplayed = [...draftedSet].filter(id => !playedSet.has(id))
    }
  }
}

Agricola.prototype.calculateScore = function(player) {
  return player.calculateScore()
}
