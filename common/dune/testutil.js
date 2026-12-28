const TestCommon = require('../lib/test_common.js')
const { DuneFactory } = require('./dune.js')

const TestUtil = { ...TestCommon }
module.exports = TestUtil

function techLocations(game) {
  const lists = []
  if (Array.isArray(game.state.techRow)) {
    lists.push(game.state.techRow)
  }
  if (Array.isArray(game.state.techPile)) {
    lists.push(game.state.techPile)
  }
  for (const stack of game.state.techStacks || []) {
    lists.push(stack)
  }
  return lists
}

function findTechTile(game, defId) {
  for (const list of techLocations(game)) {
    const index = list.findIndex(tile => tile.definition.defId === defId)
    if (index >= 0) {
      return { list, index }
    }
  }
  return null
}

// Pull a tile out of the row, the pile, or an older game's stacks.
// A hole in the face-up row is filled from the pile.
TestUtil.removeTechTile = function(game, defId) {
  const found = findTechTile(game, defId)
  if (!found) {
    return null
  }
  const [tile] = found.list.splice(found.index, 1)
  if (found.list === game.state.techRow && game.state.techPile.length > 0) {
    found.list.splice(found.index, 0, game.state.techPile.shift())
  }
  return tile
}

// Make a tile available to buy. On the single pile it moves into the face-up
// row. On the older stacks it becomes the top of its own stack.
TestUtil.surfaceTechTile = function(game, defId) {
  if (Array.isArray(game.state.techRow)) {
    const row = game.state.techRow
    const already = row.findIndex(tile => tile.definition.defId === defId)
    if (already >= 0) {
      const [tile] = row.splice(already, 1)
      row.unshift(tile)
      return
    }
    const pile = game.state.techPile || []
    const index = pile.findIndex(tile => tile.definition.defId === defId)
    if (index < 0) {
      return
    }
    const [tile] = pile.splice(index, 1)
    const displaced = row.shift()
    row.unshift(tile)
    if (displaced) {
      pile.unshift(displaced)
    }
    return
  }
  for (const stack of game.state.techStacks || []) {
    const index = stack.findIndex(tile => tile.definition.defId === defId)
    if (index >= 0) {
      const [tile] = stack.splice(index, 1)
      stack.unshift(tile)
    }
  }
}


TestUtil.fixture = function(options = {}) {
  const players = options.players || [
    { _id: 'dennis_id', name: 'dennis' },
    { _id: 'micah_id', name: 'micah' },
    { _id: 'scott_id', name: 'scott' },
    { _id: 'eliya_id', name: 'eliya' },
  ]

  const numPlayers = options.numPlayers || 3
  const activePlayers = players.slice(0, numPlayers)

  const game = DuneFactory({
    game: 'Dune Imperium: Uprising',
    // Current rules. Placed before ...options so a test can pass an older
    // version and keep that rules set. Version 11 pauses after an Agent or
    // Reveal action so a Plot can still be played once that action's effects
    // have resolved. Version 10 offers usable Tech tiles beside each decision
    // on your turn. Version 9 does not offer a freighter recall from the
    // starting space. Version 8 uses one tech pile and three face-up tiles.
    // Version 7 takes shipping rewards from the highest space down.
    version: 11,
    name: options.name || 'test_game',
    seed: options.seed || 'test_seed',
    players: activePlayers,
    numPlayers,
    shuffleSeats: false,
    useCHOAM: true,
    useRiseOfIx: options.useRiseOfIx || false,
    useEpic: options.useEpic || false,
    useImmortality: options.useImmortality || false,
    useBloodlines: options.useBloodlines || false,
    ...options,
  }, options.viewer || 'dennis')

  // Pre-assign leaders with no passive gameplay effects so selectLeaders is a no-op in tests
  const leaderData = require('./res/leaders/index.js')
  const defaultLeaders = [
    leaderData.find(l => l.name === 'Paul Atreides'),
    leaderData.find(l => l.name === "Muad'Dib"),
    leaderData.find(l => l.name === 'Gurney Halleck'),
    leaderData.find(l => l.name === 'Count Ilban Richese'),
  ]
  game.testSetBreakpoint('before-leaders', (game) => {
    game.players.all().forEach((p, i) => {
      if (!game.state.leaders[p.name]) {
        game.state.leaders[p.name] = defaultLeaders[i]
      }
    })
  })

  // Pre-assign colors so chooseColor is a no-op in tests
  const defaultColors = ['#d42e35', '#73bbfa', '#2ebd32', '#e8811c']
  game.testSetBreakpoint('initialization-complete', (game) => {
    game.players.all().forEach((p, i) => {
      if (!p.color) {
        p.color = defaultColors[i]
      }
    })

    // Force viewer-first turn order so tests don't depend on which player
    // happens to draw the Desert Mouse with a given seed. Tests that care
    // about first-player behavior pass `preserveFirstPlayer: true`.
    if (!options.preserveFirstPlayer) {
      game.state.firstPlayerIndex = 0
    }
    if (!options.chooseIxContract) {
      game.state.skipIxContractChoice = true
    }

    // Sort decks into canonical order so tests are deterministic regardless of
    // card pool size changes (which shift seeded RNG consumption).
    // Starting hand (first 5): Dagger, Dune, Diplomacy, CA, Reconnaissance = 5 persuasion, 1 sword
    // Covers all agent icon types: green, yellow, faction, -, purple
    // Remainder: Signet Ring, CA, Seek Allies, Dune, Dagger
    const deckOrder = {
      'dagger-0': 0,
      'dune-the-desert-planet-0': 1,
      'diplomacy-0': 2,
      'convincing-argument-0': 3,
      'reconnaissance-0': 4,
      'signet-ring-0': 5,
      'convincing-argument-1': 6,
      'seek-allies-0': 7,
      'dune-the-desert-planet-1': 8,
      'dagger-1': 9,
    }
    for (const player of game.players.all()) {
      const deck = game.zones.byId(`${player.name}.deck`)
      deck.sort((a, b) => {
        const slug = id => id.replace(/^starter-\w+-/, '')
        return (deckOrder[slug(a.id)] ?? 99) - (deckOrder[slug(b.id)] ?? 99)
      })
    }
    // Sort all shared decks by ID for deterministic order.
    const idSort = (a, b) => a.id.localeCompare(b.id)
    game.zones.byId('common.imperiumDeck').sort(idSort)
    game.zones.byId('common.intrigueDeck').sort(idSort)
    game.zones.byId('common.contractDeck').sort(idSort)
    game.zones.byId('common.contractMarket').sort(idSort)
    const conflictDeck = game.zones.byId('common.conflictDeck')
    conflictDeck.sort((a, b) => {
      const tierDiff = (a.definition?.tier || 0) - (b.definition?.tier || 0)
      if (tierDiff !== 0) {
        return tierDiff
      }
      return a.id.localeCompare(b.id)
    })
  })

  return game
}


TestUtil.setBoard = function(game, state) {
  // Leaders must be set before selectLeaders runs, using assignLeader for starting effects
  if (state.leaders) {
    const leaders = require('./systems/leaders.js')
    game.testSetBreakpoint('before-leaders', (game) => {
      for (const [playerName, leaderDef] of Object.entries(state.leaders)) {
        const player = game.players.byName(playerName)
        leaders.assignLeader(game, player, leaderDef)
      }
    })
  }

  // initialization-complete fires before roundStart. Use this for state that
  // roundStart reads (counters that defensive bonus draws from, influence,
  // alliances) and for deck reordering that influences the starting hand.
  game.testSetBreakpoint('initialization-complete', (game) => {
    if (state.shieldWall !== undefined) {
      game.state.shieldWall = state.shieldWall
    }
    if (state.firstPlayerIndex !== undefined) {
      game.state.firstPlayerIndex = state.firstPlayerIndex
    }
    if (state.controlMarkers) {
      Object.assign(game.state.controlMarkers, state.controlMarkers)
    }
    if (state.alliances) {
      Object.assign(game.state.alliances, state.alliances)
    }
    if (state.bonusSpice) {
      Object.assign(game.state.bonusSpice, state.bonusSpice)
    }
    if (state.makerHooks) {
      Object.assign(game.state.makerHooks, state.makerHooks)
    }

    // Conflict card: put a card matching the filter on top of the conflict deck.
    // For id-based selection we move the card from anywhere in the registry —
    // the deck only contains a sliced subset of conflicts, so id filters need
    // to reach into the full card pool to be reliable.
    if (state.conflictCard) {
      const deck = game.zones.byId('common.conflictDeck')
      const filter = state.conflictCard
      let card = null
      if (filter.id) {
        try {
          card = game.cards.byId(filter.id)
        }
        catch {
          card = null
        }
      }
      else {
        const cards = deck.cardlist()
        card = cards.find(c => {
          if (typeof filter === 'string') {
            return c.name === filter
          }
          if (filter.location) {
            return c.definition?.location === filter.location
          }
          if (filter.tier) {
            return c.definition?.tier === filter.tier
          }
          return false
        })
      }
      if (card) {
        // Use deck.push(card, 0) (rather than card.moveTo) so it works for
        // cards that were registered but never placed in a zone — only a
        // sliced subset of conflict cards land in the deck at game init, but
        // tests may reach for any conflict by id.
        deck.push(card, 0)
      }
    }

    // Reorder each player's deck so requested hand cards land at top, ready
    // for roundStart's HAND_SIZE draw. The cards must already exist in the
    // player's deck (typically starter cards).
    for (const playerName of ['dennis', 'micah', 'scott', 'eliya']) {
      const ps = state[playerName]
      if (!ps || !ps.hand) {
        continue
      }
      const deck = game.zones.byId(`${playerName}.deck`)
      for (let i = ps.hand.length - 1; i >= 0; i--) {
        const cardName = ps.hand[i]
        const card = deck.cardlist().find(c => c.name === cardName)
        if (card) {
          card.moveTo(deck, 0)
        }
      }
    }

    // Counters, influence, intrigue, contracts. roundStart's defensive bonus
    // reads troopsInSupply/troopsInGarrison, so these must be set first.
    for (const playerName of ['dennis', 'micah', 'scott', 'eliya']) {
      if (state[playerName]) {
        applyPlayerState(game, playerName, state[playerName])
      }
    }
  })

  // after-round-start fires after dealing, after deployedTroops/sandworms/
  // strength have been zeroed. Use this for state that roundStart resets.
  game.testSetBreakpoint('after-round-start', (game) => {
    if (state.round !== undefined) {
      game.state.round = state.round
    }
    if (state.phase !== undefined) {
      game.state.phase = state.phase
    }
    if (state.diceValues !== undefined) {
      game.state.testDiceValues = state.diceValues
    }
    if (state.spyPosts) {
      for (const [postId, players] of Object.entries(state.spyPosts)) {
        game.state.spyPosts[postId] = [...players]
      }
    }
    if (state.boardSpaces) {
      for (const [spaceId, occupants] of Object.entries(state.boardSpaces)) {
        if (occupants == null) {
          game.state.boardSpaces[spaceId] = []
        }
        else if (Array.isArray(occupants)) {
          game.state.boardSpaces[spaceId] = [...occupants]
        }
        else {
          game.state.boardSpaces[spaceId] = [occupants]
        }
      }
    }

    // Dreadnoughts in the conflict are player counters, not conflict maps.
    // Apply after round start so a test can put a ship in the fight.
    for (const playerName of ['dennis', 'micah', 'scott', 'eliya']) {
      const ps = state[playerName]
      if (!ps) {
        continue
      }
      const player = game.players.byName(playerName)
      if (!player) {
        continue
      }
      if (ps.dreadnoughtsInSupply !== undefined) {
        player.setCounter('dreadnoughtsInSupply', ps.dreadnoughtsInSupply, { silent: true })
      }
      if (ps.dreadnoughtsInGarrison !== undefined) {
        player.setCounter('dreadnoughtsInGarrison', ps.dreadnoughtsInGarrison, { silent: true })
      }
      if (ps.dreadnoughtsInConflict !== undefined) {
        player.setCounter('dreadnoughtsInConflict', ps.dreadnoughtsInConflict, { silent: true })
      }
    }

    // roundStart wipes deployedTroops/deployedSandworms — apply after.
    if (state.conflict) {
      const c = state.conflict
      if (c.deployedTroops) {
        Object.assign(game.state.conflict.deployedTroops, c.deployedTroops)
      }
      if (c.deployedSandworms) {
        Object.assign(game.state.conflict.deployedSandworms, c.deployedSandworms)
      }
      if (c.wonCards) {
        game.state.conflict.wonCards = c.wonCards
      }
      if (c.flippedCardIds) {
        game.state.conflict.flippedCardIds = c.flippedCardIds
      }
    }

    if (state.objectives) {
      Object.assign(game.state.objectives, state.objectives)
    }

    // Per-leader state (jessicaMemories, jessicaFlipped, feydTrack).
    if (state.jessicaMemories) {
      game.state.jessicaMemories = { ...(game.state.jessicaMemories || {}), ...state.jessicaMemories }
    }
    if (state.jessicaFlipped) {
      game.state.jessicaFlipped = { ...(game.state.jessicaFlipped || {}), ...state.jessicaFlipped }
    }
    if (state.feydTrack) {
      game.state.feydTrack = { ...(game.state.feydTrack || {}), ...state.feydTrack }
    }

    // Exact-hand override: useful when the deck-reorder hint can't deliver
    // the right hand (e.g. cards aren't in the player's deck). Searches the
    // player's deck, the imperium deck, the imperium row, and the player's
    // discard — so imperium cards can be placed directly in hand.
    for (const playerName of ['dennis', 'micah', 'scott', 'eliya']) {
      const ps = state[playerName]
      if (!ps || !ps.handExact) {
        continue
      }
      applyHandExact(game, playerName, ps.handExact)
    }

    // Pre-populate a player's played zone with named cards (typically
    // imperium cards already played as agents earlier in the round). Same
    // search order as handExact.
    for (const playerName of ['dennis', 'micah', 'scott', 'eliya']) {
      const ps = state[playerName]
      if (!ps || !ps.played) {
        continue
      }
      applyPlayed(game, playerName, ps.played)
    }
  })
}


function findCardForPlayer(game, name, cardName) {
  const zones = [
    game.zones.byId(`${name}.deck`),
    game.zones.byId('common.imperiumDeck'),
    game.zones.byId('common.imperiumRow'),
    game.zones.byId(`${name}.discard`),
  ]
  for (const zone of zones) {
    const card = zone.cardlist().find(c => c.name === cardName)
    if (card) {
      return card
    }
  }
  return null
}


function applyHandExact(game, name, handExact) {
  const handZone = game.zones.byId(`${name}.hand`)
  const deckZone = game.zones.byId(`${name}.deck`)
  for (const card of [...handZone.cardlist()]) {
    card.moveTo(deckZone)
  }
  for (const cardName of handExact) {
    const card = findCardForPlayer(game, name, cardName)
    if (!card) {
      throw new Error(`handExact: card "${cardName}" not found for ${name}`)
    }
    card.moveTo(handZone)
  }
}


function applyPlayed(game, name, played) {
  const playedZone = game.zones.byId(`${name}.played`)
  for (const cardName of played) {
    const card = findCardForPlayer(game, name, cardName)
    if (!card) {
      throw new Error(`played: card "${cardName}" not found for ${name}`)
    }
    card.moveTo(playedZone)
  }
}


function applyPlayerState(game, name, state) {
  const player = game.players.byName(name)
  if (!player) {
    return
  }

  // Resources
  const resources = ['solari', 'spice', 'water', 'vp']
  for (const resource of resources) {
    if (state[resource] !== undefined) {
      player.setCounter(resource, state[resource], { silent: true })
    }
  }

  // Agents
  if (state.agents !== undefined) {
    player.setCounter('agents', state.agents, { silent: true })
  }
  if (state.hasSwordmaster !== undefined) {
    player.setCounter('hasSwordmaster', state.hasSwordmaster ? 1 : 0, { silent: true })
  }

  // Troops
  if (state.troopsInGarrison !== undefined) {
    player.setCounter('troopsInGarrison', state.troopsInGarrison, { silent: true })
  }
  if (state.troopsInSupply !== undefined) {
    player.setCounter('troopsInSupply', state.troopsInSupply, { silent: true })
  }

  // Dreadnoughts. Setup writes supply during initializePlayers, which is
  // before this breakpoint, so a test can place ships after that.
  if (state.dreadnoughtsInSupply !== undefined) {
    player.setCounter('dreadnoughtsInSupply', state.dreadnoughtsInSupply, { silent: true })
  }
  if (state.dreadnoughtsInGarrison !== undefined) {
    player.setCounter('dreadnoughtsInGarrison', state.dreadnoughtsInGarrison, { silent: true })
  }
  if (state.dreadnoughtsInConflict !== undefined) {
    player.setCounter('dreadnoughtsInConflict', state.dreadnoughtsInConflict, { silent: true })
  }

  // Spies
  if (state.spiesInSupply !== undefined) {
    player.setCounter('spiesInSupply', state.spiesInSupply, { silent: true })
  }

  // Faction influence
  if (state.influence) {
    for (const [faction, value] of Object.entries(state.influence)) {
      player.setCounter(`influence_${faction}`, value, { silent: true })
    }
  }

  // High Council
  if (state.hasHighCouncil !== undefined) {
    player.setCounter('hasHighCouncil', state.hasHighCouncil ? 1 : 0, { silent: true })
  }

  // Intrigue cards: move named cards from intrigue deck to player's intrigue zone
  if (state.intrigue) {
    const intrigueDeck = game.zones.byId('common.intrigueDeck')
    const playerIntrigue = game.zones.byId(`${name}.intrigue`)
    for (const cardName of state.intrigue) {
      const card = intrigueDeck.cardlist().find(c => c.name === cardName)
      if (card) {
        card.moveTo(playerIntrigue)
      }
    }
  }

  // Contracts: move named cards from contract deck/market to player's contracts zone
  if (state.contracts) {
    const contractDeck = game.zones.byId('common.contractDeck')
    const contractMarket = game.zones.byId('common.contractMarket')
    const playerContracts = game.zones.byId(`${name}.contracts`)
    for (const cardName of state.contracts) {
      const allContracts = [...contractMarket.cardlist(), ...contractDeck.cardlist()]
      const card = allContracts.find(c => c.name === cardName)
      if (card) {
        card.moveTo(playerContracts)
      }
    }
  }

  // Completed contracts: move N cards from contract deck/market to the
  // player's completed-contracts zone. Useful for testing effects that
  // scale with the number of completed contracts (e.g. Interstellar Trade).
  // Accepts either an integer count (anonymous filler) or an array of names.
  if (state.contractsCompleted !== undefined) {
    const contractDeck = game.zones.byId('common.contractDeck')
    const contractMarket = game.zones.byId('common.contractMarket')
    const completedZone = game.zones.byId(`${name}.contractsCompleted`)
    const pool = [...contractMarket.cardlist(), ...contractDeck.cardlist()]
    if (typeof state.contractsCompleted === 'number') {
      for (let i = 0; i < state.contractsCompleted && i < pool.length; i++) {
        pool[i].moveTo(completedZone)
      }
    }
    else if (Array.isArray(state.contractsCompleted)) {
      for (const cardName of state.contractsCompleted) {
        const card = pool.find(c => c.name === cardName)
        if (card) {
          card.moveTo(completedZone)
        }
      }
    }
  }

  // Reserve cards (e.g. The Spice Must Flow) acquired into discard. Useful
  // for endgame intrigue tests that count owned TSMF copies.
  if (state.reserveAcquired) {
    const discardZone = game.zones.byId(`${name}.discard`)
    for (const [cardName, count] of Object.entries(state.reserveAcquired)) {
      const sourceZoneId = cardName.includes('Spice Must Flow')
        ? 'common.reserve.spiceMustFlow'
        : 'common.reserve.prepareTheWay'
      const reserveZone = game.zones.byId(sourceZoneId)
      const cards = reserveZone.cardlist().slice(0, count)
      for (const card of cards) {
        card.moveTo(discardZone)
      }
    }
  }

  // state.hand and state.handExact are processed in setBoard's breakpoints,
  // not here.
}


TestUtil.testBoard = function(game, expected) {
  const errors = []

  // Game-level assertions
  if (expected.round !== undefined) {
    assertEq(errors, 'round', game.state.round, expected.round)
  }
  if (expected.phase !== undefined) {
    assertEq(errors, 'phase', game.state.phase, expected.phase)
  }
  if (expected.shieldWall !== undefined) {
    assertEq(errors, 'shieldWall', game.state.shieldWall, expected.shieldWall)
  }

  if (expected.controlMarkers) {
    for (const [loc, owner] of Object.entries(expected.controlMarkers)) {
      assertEq(errors, `controlMarkers.${loc}`, game.state.controlMarkers[loc], owner)
    }
  }

  // Conflict state assertions
  if (expected.conflict) {
    const c = expected.conflict
    if (c.deployedTroops) {
      for (const [name, count] of Object.entries(c.deployedTroops)) {
        assertEq(errors, `conflict.deployedTroops.${name}`, game.state.conflict.deployedTroops[name] || 0, count)
      }
    }
    if (c.deployedSandworms) {
      for (const [name, count] of Object.entries(c.deployedSandworms)) {
        assertEq(errors, `conflict.deployedSandworms.${name}`, game.state.conflict.deployedSandworms[name] || 0, count)
      }
    }
  }

  // Per-player assertions
  for (const playerName of ['dennis', 'micah', 'scott', 'eliya']) {
    if (!expected[playerName]) {
      continue
    }

    const player = game.players.byName(playerName)
    const exp = expected[playerName]

    // Resources
    for (const resource of ['solari', 'spice', 'water', 'vp']) {
      if (exp[resource] !== undefined) {
        assertEq(errors, `${playerName}.${resource}`, player.getCounter(resource), exp[resource])
      }
    }

    // Troops
    if (exp.troopsInGarrison !== undefined) {
      assertEq(errors, `${playerName}.troopsInGarrison`, player.troopsInGarrison, exp.troopsInGarrison)
    }
    if (exp.troopsInSupply !== undefined) {
      assertEq(errors, `${playerName}.troopsInSupply`, player.troopsInSupply, exp.troopsInSupply)
    }
    if (exp.dreadnoughtsInSupply !== undefined) {
      assertEq(errors, `${playerName}.dreadnoughtsInSupply`, player.dreadnoughtsInSupply, exp.dreadnoughtsInSupply)
    }
    if (exp.dreadnoughtsInGarrison !== undefined) {
      assertEq(errors, `${playerName}.dreadnoughtsInGarrison`, player.dreadnoughtsInGarrison, exp.dreadnoughtsInGarrison)
    }
    if (exp.dreadnoughtsInConflict !== undefined) {
      assertEq(errors, `${playerName}.dreadnoughtsInConflict`, player.dreadnoughtsInConflict, exp.dreadnoughtsInConflict)
    }

    // Spies
    if (exp.spiesInSupply !== undefined) {
      assertEq(errors, `${playerName}.spiesInSupply`, player.spiesInSupply, exp.spiesInSupply)
    }

    // Faction influence
    if (exp.influence) {
      for (const [faction, value] of Object.entries(exp.influence)) {
        assertEq(errors, `${playerName}.influence.${faction}`, player.getInfluence(faction), value)
      }
    }

    // Agents
    if (exp.availableAgents !== undefined) {
      assertEq(errors, `${playerName}.availableAgents`, player.availableAgents, exp.availableAgents)
    }
  }

  if (errors.length > 0) {
    throw new Error('testBoard failures:\n' + errors.join('\n'))
  }
}


function assertEq(errors, label, actual, expected) {
  if (actual !== expected) {
    errors.push(`  ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
  }
}


/**
 * Play a Plot intrigue card from the side channel on the open decision.
 * The card is not one of the listed choices. Mirrors Agricola's anytimeAction.
 */
TestUtil.playPlot = function(game, cardIdOrName) {
  const request = game.waiting
  const selector = request.selectors[0]
  const plots = selector.plotActions || []
  const plot = plots.find(p => p.cardId === cardIdOrName || p.title === cardIdOrName)
  if (!plot) {
    const names = plots.map(p => p.title).join(', ') || '(none)'
    throw new Error(`No playable plot "${cardIdOrName}" on "${selector.title}". Offered: ${names}`)
  }
  return game.respondToInputRequest({
    actor: selector.actor,
    title: selector.title,
    selection: { action: 'play-plot', cardId: plot.cardId },
  })
}

/**
 * Use a Tech tile from the side channel on the open decision.
 * The tile is not one of the listed choices.
 */
TestUtil.useTech = function(game, techIdOrTitle) {
  const request = game.waiting
  const selector = request.selectors[0]
  const techs = selector.techActions || []
  const tech = techs.find(entry => entry.id === techIdOrTitle || entry.title === techIdOrTitle)
  if (!tech) {
    const names = techs.map(entry => entry.title).join(', ') || '(none)'
    throw new Error(`No usable tech "${techIdOrTitle}" on "${selector.title}". Offered: ${names}`)
  }
  return game.respondToInputRequest({
    actor: selector.actor,
    title: selector.title,
    selection: { action: 'use-tech', techId: tech.id },
  })
}

TestUtil.currentChoices = function(game) {
  if (!game.waiting) {
    return []
  }
  const selector = game.waiting.selectors[0]
  if (!selector || !selector.choices) {
    return []
  }
  return selector.choices.map(c => typeof c === 'object' ? c.title : String(c))
}
