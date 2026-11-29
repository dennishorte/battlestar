const { DuneCard } = require('../DuneCard.js')
const constants = require('../res/constants.js')
const util = require('../../lib/util.js')
const deploy = require('./deploy.js')

// Lazy require to avoid circular dependency between deckEngine and playerTurns.
function _resolveEffectLazy() {
  return require('../phases/playerTurns.js').resolveEffect
}

/**
 * Draw cards from a player's deck into their hand.
 * When the deck is empty, reshuffles the discard pile to form a new deck.
 */
function drawCards(game, player, count) {
  const deckZone = game.zones.byId(`${player.name}.deck`)
  const handZone = game.zones.byId(`${player.name}.hand`)
  const discardZone = game.zones.byId(`${player.name}.discard`)

  const drawnCards = []
  for (let i = 0; i < count; i++) {
    if (deckZone.cardlist().length === 0) {
      // Reshuffle discard into deck
      if (discardZone.cardlist().length === 0) {
        break // Nothing left to draw
      }
      const discardCards = discardZone.cardlist()
      for (const card of discardCards) {
        card.moveTo(deckZone)
      }
      deckZone.shuffle(game.random)
    }

    const cards = deckZone.cardlist()
    if (cards.length > 0) {
      const card = cards[0]
      card.moveTo(handZone)
      drawnCards.push(card)
    }
  }

  if (drawnCards.length > 0) {
    game.log.addPrivate({
      viewer: player,
      template: '{player} draws {cards}',
      redactedTemplate: drawnCards.length === 1
        ? '{player} draws 1 card'
        : '{player} draws {count} cards',
      args: { player, cards: drawnCards, count: drawnCards.length },
    })
  }

  return drawnCards.length
}

/**
 * Move a card from the player's hand to their played area (for agent turns).
 */
function playCard(game, player, card) {
  const playedZone = game.zones.byId(`${player.name}.played`)
  card.moveTo(playedZone)
  game.log.add({
    template: '{player} plays {card}',
    args: { player, card },
    summary: true,
  })
}

/**
 * Reveal all remaining cards in the player's hand (for reveal turns).
 */
function revealHand(game, player) {
  const handZone = game.zones.byId(`${player.name}.hand`)
  const revealedZone = game.zones.byId(`${player.name}.revealed`)
  const cards = handZone.cardlist()

  for (const card of cards) {
    card.moveTo(revealedZone)
  }


  return cards
}

/**
 * Discard a card from the player's hand to their discard pile.
 */
function discardCard(game, player, card) {
  const discardZone = game.zones.byId(`${player.name}.discard`)
  card.moveTo(discardZone)
  game.log.add({
    template: '{player} discards {card}',
    args: { player, card },
  })
  if (typeof card.definition?.onDiscard === 'function') {
    card.definition.onDiscard(game, player, card, { resolveEffect: _resolveEffectLazy() })
  }
  require('../phases/playerTurns.js').resolveUnload(game, player, card)
}

/**
 * Trash a card (remove it from the game).
 */
function trashCard(game, card, player) {
  const trashZone = game.zones.byId('common.trash')
  card.moveTo(trashZone)
  game.log.add({
    template: '{card} is trashed',
    args: { card },
  })
  if (typeof card.definition?.onTrash === 'function') {
    card.definition.onTrash(game, player, card, { resolveEffect: _resolveEffectLazy() })
  }
  require('../phases/playerTurns.js').resolveUnload(game, player, card)
}

/**
 * Grant the Call to Arms troop bonus, if active, for a card acquisition.
 * Shared by every acquisition path that resolves within the player's own
 * turn (main acquire loop, Inspire Awe, Bypass Protocol) so the bonus isn't
 * lost when a card is acquired by something other than the main Reveal Turn
 * acquire loop. Not called from Impress, whose acquisition happens during
 * the later, separate Combat phase — outside "your Reveal turn this round".
 */
function applyAcquireTroopBonus(game, player) {
  if (!game.state.turnTracking?.troopOnAcquire) {
    return
  }
  const recruit = deploy.recruitTroops(game, player, 1, { silent: true })
  if (recruit > 0) {
    game.log.add({ template: '{player}: +1 Troop (Call to Arms)', args: { player } })
  }
}

/**
 * Acquire a card from the Imperium Row or Reserve into the player's discard pile.
 */
function acquireCard(game, player, card) {
  const discardZone = game.zones.byId(`${player.name}.discard`)
  card.moveTo(discardZone)
  game.log.add({
    template: '{player} acquires {card}',
    args: { player, card },
    summary: true,
  })

  // Refill Imperium Row if the card came from there
  refillImperiumRow(game)
}

/**
 * Refill the Imperium Row to 5 cards from the Imperium Deck.
 *
 * Under the Conveyor Belt (Shift) variant, every refill — not just the one
 * triggered by `applyShiftRefresh` at end of recall — must insert new cards
 * at position 0 (newest first). Otherwise a card acquired mid-round would be
 * appended at the tail and could immediately be treated as "oldest" and fall
 * off the row, while genuinely old cards near the head survive. Pass
 * `atHead` explicitly only to override this per-settings default.
 */
function refillImperiumRow(game, { silent = false, atHead = game.settings.imperiumRowRefresh === 'shift' } = {}) {
  const rowZone = game.zones.byId('common.imperiumRow')
  const deckZone = game.zones.byId('common.imperiumDeck')

  while (rowZone.cardlist().length < constants.IMPERIUM_ROW_SIZE) {
    const deckCards = deckZone.cardlist()
    if (deckCards.length === 0) {
      break
    }
    const card = deckCards[0]
    if (atHead) {
      card.moveTo(rowZone, 0)
    }
    else {
      card.moveTo(rowZone)
    }
    if (!silent) {
      game.log.add({
        template: '{card} is added to the Imperium Row',
        args: { card },
      })
    }
  }
}

/**
 * Clean up a player's played and revealed cards at end of reveal turn.
 * All go to discard pile.
 */
function cleanUp(game, player) {
  const playedZone = game.zones.byId(`${player.name}.played`)
  const revealedZone = game.zones.byId(`${player.name}.revealed`)
  const discardZone = game.zones.byId(`${player.name}.discard`)

  for (const card of playedZone.cardlist()) {
    card.moveTo(discardZone)
  }
  for (const card of revealedZone.cardlist()) {
    card.moveTo(discardZone)
  }
}

/**
 * Draw an intrigue card for a player.
 */
function drawIntrigueCard(game, player, count = 1) {
  const intrigueDeck = game.zones.byId('common.intrigueDeck')
  const playerIntrigue = game.zones.byId(`${player.name}.intrigue`)

  const drawnCards = []
  for (let i = 0; i < count; i++) {
    const cards = intrigueDeck.cardlist()
    if (cards.length === 0) {
      break
    }
    const card = cards[0]
    card.moveTo(playerIntrigue)
    drawnCards.push(card)
  }

  if (drawnCards.length > 0) {
    game.log.addPrivate({
      viewer: player,
      template: '{player} draws Intrigue: {cards}',
      redactedTemplate: drawnCards.length === 1
        ? '{player} draws an Intrigue card'
        : '{player} draws {count} Intrigue cards',
      args: { player, cards: drawnCards, count: drawnCards.length },
    })
  }

  // Version 5: a Plot just drawn can be played before the rest of this
  // resolution. Lazy require — playerTurns already requires this module.
  require('../phases/playerTurns.js').maybePlotDrawPause(game, player)

  return drawnCards.length
}

/**
 * Create and register card instances from card definitions,
 * and place them in the appropriate zone.
 */
function initializeCards(game) {
  const settings = game.settings

  // Create Imperium deck cards
  const imperiumDeckZone = game.zones.byId('common.imperiumDeck')
  const imperiumCards = require('../res/index.js').getImperiumCards(settings)
  for (const cardDef of imperiumCards) {
    for (let i = 0; i < (cardDef.count || 1); i++) {
      const id = `imperium-${cardDef.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${i}`
      const card = new DuneCard(game, { ...cardDef, defId: cardDef.id, id, type: 'imperium' })
      game.cards.register(card)
      card.setHome(imperiumDeckZone)
      imperiumDeckZone.push(card)
    }
  }
  imperiumDeckZone.shuffle(game.random)

  // Create Intrigue deck cards
  const intrigueDeckZone = game.zones.byId('common.intrigueDeck')
  const intrigueCards = require('../res/index.js').getIntrigueCards(settings)
  for (const cardDef of intrigueCards) {
    for (let i = 0; i < (cardDef.count || 1); i++) {
      const id = `intrigue-${cardDef.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${i}`
      const card = new DuneCard(game, { ...cardDef, defId: cardDef.id, id, type: 'intrigue' })
      game.cards.register(card)
      card.setHome(intrigueDeckZone)
      intrigueDeckZone.push(card)
    }
  }
  intrigueDeckZone.shuffle(game.random)

  // Create Reserve cards (Prepare the Way and The Spice Must Flow)
  const reserveCards = require('../res/index.js').getReserveCards(settings)
  for (const cardDef of reserveCards) {
    const zoneName = cardDef.name.includes('Prepare')
      ? 'common.reserve.prepareTheWay'
      : cardDef.name.includes('Spice Must Flow')
        ? 'common.reserve.spiceMustFlow'
        : null

    if (!zoneName) {
      continue
    }

    const zone = game.zones.byId(zoneName)
    for (let i = 0; i < (cardDef.count || 1); i++) {
      const id = `reserve-${cardDef.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${i}`
      const card = new DuneCard(game, { ...cardDef, defId: cardDef.id, id, type: 'reserve' })
      game.cards.register(card)
      card.setHome(zone)
      zone.push(card)
    }
  }

  // Build Conflict deck: shuffle tier III (all 4), deal 5 tier II on top, deal 1 tier I on top.
  // Epic mode uses a different deck and never slices a tier that could drop Economic Supremacy.
  const conflictDeckZone = game.zones.byId('common.conflictDeck')
  const conflictCards = require('../res/index.js').getConflictCards(settings)
  if (settings.useEpic && settings.useRiseOfIx) {
    buildEpicConflictDeck(game, conflictDeckZone, conflictCards)
  }
  else {
    const tierI = [], tierII = [], tierIII = []
    for (const cardDef of conflictCards) {
      if (cardDef.epicOnly) {
        continue
      }
      const card = new DuneCard(game, { ...cardDef, defId: cardDef.id, type: 'conflict' })
      game.cards.register(card)
      card.setHome(conflictDeckZone)
      if (cardDef.tier === 1) {
        tierI.push(card)
      }
      else if (cardDef.tier === 2) {
        tierII.push(card)
      }
      else if (cardDef.tier === 3) {
        tierIII.push(card)
      }
    }
    // Shuffle each tier
    util.array.shuffle(tierIII, game.random)
    util.array.shuffle(tierII, game.random)
    util.array.shuffle(tierI, game.random)
    // Stack the deck: tier I on top (index 0), tier II middle, tier III bottom.
    // push(card, 0) inserts at the top.
    for (const card of tierIII.slice(0, constants.CONFLICT_III_COUNT)) {
      conflictDeckZone.push(card)
    }
    for (const card of tierII.slice(0, constants.CONFLICT_II_COUNT)) {
      conflictDeckZone.push(card, 0)
    }
    for (const card of tierI.slice(0, constants.CONFLICT_I_COUNT)) {
      conflictDeckZone.push(card, 0)
    }
  }

  // Create starting deck for each player
  const starterCards = require('../res/index.js').getStarterCards(settings)
  for (const player of game.players.all()) {
    const deckZone = game.zones.byId(`${player.name}.deck`)
    for (const cardDef of starterCards) {
      const count = cardDef.countPerPlayer || 1
      for (let i = 0; i < count; i++) {
        const id = `starter-${player.name}-${cardDef.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${i}`
        const card = new DuneCard(game, { ...cardDef, defId: cardDef.id, id, type: 'starter' })
        game.cards.register(card)
        card.setHome(deckZone)
        deckZone.push(card)
      }
    }
    if (settings.useEpic && settings.useRiseOfIx) {
      swapControlTheSpice(game, player, deckZone)
    }
    deckZone.shuffle(game.random)
  }

  // Fill the Imperium Row
  refillImperiumRow(game, { silent: true })

  initializeTechStacks(game)
}

// Five Uprising Conflict II cards on top of Uprising's four Conflict III cards
// plus Economic Supremacy. No Conflict I. Every Conflict III is kept.
function buildEpicConflictDeck(game, conflictDeckZone, conflictCards) {
  const tierII = []
  const tierIII = []
  for (const cardDef of conflictCards) {
    if (cardDef.epicOnly) {
      continue
    }
    const card = new DuneCard(game, { ...cardDef, defId: cardDef.id, type: 'conflict' })
    game.cards.register(card)
    card.setHome(conflictDeckZone)
    if (cardDef.source === 'Uprising' && cardDef.tier === 2) {
      tierII.push(card)
    }
    else if (cardDef.source === 'Uprising' && cardDef.tier === 3) {
      tierIII.push(card)
    }
  }

  const supremacyDef = require('../res/cards/conflict/conflict-economic-supremacy.js')
  if (!tierIII.some(card => card.definition.id === supremacyDef.id)) {
    const supremacy = new DuneCard(game, {
      ...supremacyDef,
      defId: supremacyDef.id,
      type: 'conflict',
    })
    game.cards.register(supremacy)
    supremacy.setHome(conflictDeckZone)
    tierIII.push(supremacy)
  }

  util.array.shuffle(tierIII, game.random)
  util.array.shuffle(tierII, game.random)
  for (const card of tierIII) {
    conflictDeckZone.push(card)
  }
  for (const card of tierII.slice(0, constants.CONFLICT_II_COUNT)) {
    conflictDeckZone.push(card, 0)
  }
}

// Replace one Dune, the Desert Planet. The other copy stays.
function swapControlTheSpice(game, player, deckZone) {
  const deserts = deckZone.cardlist().filter(card => card.defId === 'dune-the-desert-planet')
  const desert = deserts[deserts.length - 1]
  if (!desert) {
    return
  }
  desert.moveTo(game.zones.byId('common.trash'))
  const control = require('../res/cards/starter/control-the-spice.js')
  const card = new DuneCard(game, {
    ...control,
    defId: control.id,
    id: `starter-${player.name}-control-the-spice-0`,
    type: 'starter',
  })
  game.cards.register(card)
  card.setHome(deckZone)
  deckZone.push(card)
}

// Epic draws one intrigue card for each player, then Hundro uses Intelligence.
function applyEpicSetup(game) {
  if (!game.settings.useEpic || !game.settings.useRiseOfIx) {
    return
  }
  for (const player of game.players.all()) {
    drawIntrigueCard(game, player, 1)
  }
  const { getLeader } = require('./leaders.js')
  for (const player of game.players.all()) {
    const leader = getLeader(game, player)
    if (leader && leader.name === 'Viscount Hundro Moritani' && typeof leader.intelligence === 'function') {
      leader.intelligence(game, player)
    }
  }
}

function initializeTechStacks(game) {
  if (!game.settings.useRiseOfIx) {
    return
  }
  const tiles = require('../res/index.js').getTechCards(game.settings)
    .filter(tile => tile.source === 'Rise of Ix')
  const cards = tiles.map(def => {
    const card = new DuneCard(game, { ...def, defId: def.id, id: `tech-${def.id}`, type: 'tech' })
    game.cards.register(card)
    return card
  })
  util.array.shuffle(cards, game.random)
  // Deviation from the printed rule, which splits these into three stacks of
  // six and only reveals the top of the stack that was bought. Here every
  // face-down tile is one pile, and the first three are the ones available.
  if ((game.settings.version || 1) >= 8) {
    const rowSize = require('./tech.js').TECH_ROW_SIZE
    game.state.techRow = cards.slice(0, rowSize)
    game.state.techPile = cards.slice(rowSize)
    return
  }
  game.state.techStacks = [[], [], []]
  for (let i = 0; i < cards.length; i++) {
    game.state.techStacks[i % 3].push(cards[i])
  }
}

// Six Foldspace cards, created only for Ilesa. Nothing else draws from this pile.
function createFoldspacePile(game) {
  if (!game.settings.useRiseOfIx) {
    return
  }
  const zone = game.zones.byId('common.reserve.foldspace')
  if (!zone || zone.cardlist().length > 0) {
    return
  }
  const foldspace = require('../res/cards/reserve/foldspace.js')
  const copies = foldspace.count || 6
  for (let i = 0; i < copies; i++) {
    const id = `reserve-foldspace-${i}`
    const card = new DuneCard(game, { ...foldspace, defId: foldspace.id, id, type: 'reserve' })
    game.cards.register(card)
    card.setHome(zone)
    zone.push(card)
  }
}

module.exports = {
  drawCards,
  playCard,
  revealHand,
  discardCard,
  trashCard,
  acquireCard,
  applyAcquireTroopBonus,
  refillImperiumRow,
  cleanUp,
  drawIntrigueCard,
  initializeCards,
  createFoldspacePile,
  applyEpicSetup,
}
