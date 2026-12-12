const { AgricolaPlayer } = require('../AgricolaPlayer.js')
const res = require('../res/index.js')


// ---------------------------------------------------------------------------
// Unused spaces calculation
// ---------------------------------------------------------------------------

AgricolaPlayer.prototype.getUnusedSpaceCount = function() {
  let count = 0
  for (let row = 0; row < res.constants.farmyardRows; row++) {
    for (let col = 0; col < res.constants.farmyardCols; col++) {
      const space = this.farmyard.grid[row][col]
      // Unused = empty without stable, and not in a pasture
      if (space.type === 'empty' && !space.hasStable) {
        if (!this.getPastureAtSpace(row, col)) {
          count++
        }
      }
    }
  }
  return count
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

AgricolaPlayer.prototype.getScoreState = function() {
  return this.game.withStartOfScoring(() => this._getScoreState())
}

AgricolaPlayer.prototype._getScoreState = function() {
  let fields = this.getFieldCount()
  for (const cardId of this.playedMinorImprovements) {
    const card = this.cards.byId(cardId)
    if (card && card.definition.wildcardRoles
        && card.definition.wildcardRoles.includes('field')) {
      fields++
    }
  }
  return {
    fields,
    pastures: this.getPastureCount(),
    grain: this.getTotalGrain(),
    vegetables: this.getTotalVegetables(),
    sheep: this.getTotalAnimals('sheep'),
    boar: this.getTotalAnimals('boar'),
    cattle: this.getTotalAnimals('cattle'),
    rooms: this.getRoomCount(),
    roomType: this.roomType,
    familyMembers: this.familyMembers,
    unusedSpaces: this.getUnusedSpaceCount(),
    fencedStables: this.getFencedStableCount(),
    beggingCards: this.beggingCards,
    cardPoints: this.getCardPoints(),
    cardPointsBreakdown: this.getCardPointsBreakdown(),
    bonusPoints: this.getBonusPoints(),
    bonusPointsBreakdown: this.getBonusPointsBreakdown(),
  }
}

AgricolaPlayer.prototype.getCardPoints = function() {
  let points = 0
  for (const id of this.majorImprovements) {
    const imp = this.cards.byId(id)
    if (imp) {
      points += imp.victoryPoints || 0
    }
  }
  for (const id of this.playedMinorImprovements) {
    const card = this.cards.byId(id)
    if (card && card.vps) {
      points += card.vps
    }
  }
  return points
}

// Per-card breakdown of the printed base VP on majors and minors.
// Sum of entry.points equals getCardPoints().
AgricolaPlayer.prototype.getCardPointsBreakdown = function() {
  const entries = []
  for (const id of this.majorImprovements) {
    const card = this.cards.byId(id)
    if (card && card.victoryPoints) {
      entries.push({ label: card.name, points: card.victoryPoints })
    }
  }
  for (const id of this.playedMinorImprovements) {
    const card = this.cards.byId(id)
    if (card && card.vps) {
      entries.push({ label: card.name, points: card.vps })
    }
  }
  entries.sort((a, b) => b.points - a.points)
  return entries
}

AgricolaPlayer.prototype.getBonusPoints = function() {
  return this.game.withStartOfScoring(() => this._getBonusPoints())
}

AgricolaPlayer.prototype._getBonusPoints = function() {
  let points = this.bonusPoints || 0

  // Bonus from major improvements with getEndGamePoints hook
  for (const id of this.majorImprovements) {
    const imp = this.cards.byId(id)
    if (imp && imp.hasHook('getEndGamePoints')) {
      points += imp.callHook('getEndGamePoints', this, this.game)
    }
  }

  // Bonus from minor improvements with getEndGamePoints hook
  for (const id of this.playedMinorImprovements) {
    const card = this.cards.byId(id)
    if (card && card.hasHook('getEndGamePoints')) {
      points += card.callHook('getEndGamePoints', this, this.game)
    }
  }

  // Bonus from occupations
  for (const id of this.playedOccupations) {
    const card = this.cards.byId(id)
    if (card && card.hasHook('getEndGamePoints')) {
      points += card.callHook('getEndGamePoints', this, this.game)
    }
  }

  // Bonuses from cards with getEndGamePointsAllPlayers (any player's card grants to qualifying players)
  // Skip if endGame() already applied these to this.bonusPoints to avoid double-counting
  if (!this._endGameAllPlayersBonusApplied) {
    for (const player of this.game.players.all()) {
      for (const id of [...player.playedOccupations, ...player.playedMinorImprovements]) {
        const card = this.cards.byId(id)
        if (card && card.hasHook('getEndGamePointsAllPlayers')) {
          const bonuses = card.callHook('getEndGamePointsAllPlayers', this.game)
          points += bonuses[this.name] || 0
        }
      }
    }
  }

  // End-game resource→VP exchanges (Pottery, Joinery, Basketmaker's Workshop, Large Pottery).
  // Computed on-the-fly for UI previews. Once endGame() commits the exchange,
  // the spent resources are removed and the bonus is baked into this.bonusPoints,
  // so this computation naturally yields 0.
  if (!this._endGameExchangeApplied) {
    const exchange = this.computeEndGameExchanges()
    points += exchange.bonus
  }

  return points
}

// Per-source breakdown of bonus points for the score display. Sum of entry.points
// equals getBonusPoints(). Combines committed bonus (tracked by card name via the
// hook stack in addBonusPoints) with live-computed end-game contributions.
AgricolaPlayer.prototype.getBonusPointsBreakdown = function() {
  return this.game.withStartOfScoring(() => this._getBonusPointsBreakdown())
}

AgricolaPlayer.prototype._getBonusPointsBreakdown = function() {
  const byLabel = {}
  const push = (label, points) => {
    if (!points) {
      return
    }
    byLabel[label] = (byLabel[label] || 0) + points
  }

  // Committed bonus (addBonusPoints calls with labels via hook stack or explicit)
  for (const [label, amount] of Object.entries(this._bonusPointsLog || {})) {
    push(label, amount)
  }
  // Reconcile any committed bonusPoints not present in the log
  const logSum = Object.values(this._bonusPointsLog || {}).reduce((a, b) => a + b, 0)
  const uncategorized = (this.bonusPoints || 0) - logSum
  if (uncategorized !== 0) {
    push('Other', uncategorized)
  }

  // Per-card getEndGamePoints (never committed — computed live)
  for (const id of this.majorImprovements) {
    const card = this.cards.byId(id)
    if (card && card.hasHook('getEndGamePoints')) {
      push(card.name, card.callHook('getEndGamePoints', this, this.game))
    }
  }
  for (const id of this.playedMinorImprovements) {
    const card = this.cards.byId(id)
    if (card && card.hasHook('getEndGamePoints')) {
      push(card.name, card.callHook('getEndGamePoints', this, this.game))
    }
  }
  for (const id of this.playedOccupations) {
    const card = this.cards.byId(id)
    if (card && card.hasHook('getEndGamePoints')) {
      push(card.name, card.callHook('getEndGamePoints', this, this.game))
    }
  }

  // All-players hooks: committed to log during endGame; otherwise live
  if (!this._endGameAllPlayersBonusApplied) {
    for (const player of this.game.players.all()) {
      for (const id of [...player.playedOccupations, ...player.playedMinorImprovements]) {
        const card = this.cards.byId(id)
        if (card && card.hasHook('getEndGamePointsAllPlayers')) {
          const bonuses = card.callHook('getEndGamePointsAllPlayers', this.game)
          push(card.name, bonuses[this.name] || 0)
        }
      }
    }
  }

  // End-game exchanges: committed to log during endGame; otherwise live
  if (!this._endGameExchangeApplied) {
    const exchange = this.computeEndGameExchanges()
    for (const entry of exchange.perCard) {
      push(entry.cardName, entry.vp)
    }
  }

  const entries = Object.entries(byLabel)
    .filter(([, points]) => points !== 0)
    .map(([label, points]) => ({ label, points }))
  entries.sort((a, b) => b.points - a.points)
  return entries
}

// Get count of all improvements (major + minor)
AgricolaPlayer.prototype.getImprovementCount = function() {
  return this.majorImprovements.length + this.playedMinorImprovements.length
}

// Get count of grain fields (fields with grain planted)
AgricolaPlayer.prototype.getGrainFieldCount = function() {
  let count = 0
  for (let row = 0; row < res.constants.farmyardRows; row++) {
    for (let col = 0; col < res.constants.farmyardCols; col++) {
      const space = this.farmyard.grid[row][col]
      if (space.type === 'field' && space.crop === 'grain') {
        count++
      }
    }
  }
  for (const vf of this.virtualFields) {
    if (vf.crop === 'grain' && vf.cropCount > 0) {
      count++
    }
  }
  return count
}

AgricolaPlayer.prototype.getVegetableFieldCount = function() {
  let count = 0
  for (let row = 0; row < res.constants.farmyardRows; row++) {
    for (let col = 0; col < res.constants.farmyardCols; col++) {
      const space = this.farmyard.grid[row][col]
      if (space.type === 'field' && space.crop === 'vegetables') {
        count++
      }
    }
  }
  for (const vf of this.virtualFields) {
    if (vf.crop === 'vegetables' && vf.cropCount > 0) {
      count++
    }
  }
  return count
}

// Get total pasture spaces
AgricolaPlayer.prototype.getPastureSpaceCount = function() {
  let count = 0
  for (const pasture of this.farmyard.pastures) {
    count += pasture.spaces.length
  }
  return count
}

// Get count of unfenced stables
AgricolaPlayer.prototype.getUnfencedStableCount = function() {
  let count = 0
  for (let row = 0; row < res.constants.farmyardRows; row++) {
    for (let col = 0; col < res.constants.farmyardCols; col++) {
      const space = this.farmyard.grid[row][col]
      if (space.hasStable && !this.getPastureAtSpace(row, col)) {
        count++
      }
    }
  }
  return count
}

// Get count of pastures with at least min spaces (e.g. Fellow Grazer: 3+ spaces)
AgricolaPlayer.prototype.getPasturesWithMinSpaces = function(min) {
  let count = 0
  for (const pasture of this.farmyard.pastures) {
    if (pasture.spaces && pasture.spaces.length >= min) {
      count++
    }
  }
  return count
}

// Get count of cooking improvements (majors with canCook) for Cookery Outfitter
AgricolaPlayer.prototype.getCookingImprovementCount = function() {
  let count = 0
  for (const id of this.majorImprovements) {
    const imp = this.cards.byId(id)
    if (imp && imp.cookingRates) {
      count++
    }
  }
  return count
}

// Get cards that trigger on specific hooks
AgricolaPlayer.prototype.getCardsWithHook = function(hookName) {
  return this.getActiveCards().filter(card => card.hasHook(hookName))
}

AgricolaPlayer.prototype.calculateScore = function() {
  const state = this.getScoreState()
  return res.calculateTotalScore(state)
}

AgricolaPlayer.prototype.getScoreBreakdown = function() {
  const state = this.getScoreState()
  return res.getScoreBreakdown(state)
}
