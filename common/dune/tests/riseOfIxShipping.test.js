const t = require('../testutil')

function parkFreighter(game, position) {
  game.testSetBreakpoint('turn-ready', (g) => {
    const dennis = g.players.byName('dennis')
    if (g.state.currentTurnPlayer === 'dennis' && g.state.round === 1 && dennis.freighterPosition === 0) {
      dennis.setCounter('freighterPosition', position, { silent: true })
    }
  })
}

function giveTile(game, playerName, defId) {
  game.testSetBreakpoint('initialization-complete', (g) => {
    const tile = t.removeTechTile(g, defId)
    if (!tile) {
      throw new Error(`missing tile ${defId}`)
    }
    if (!g.state.ownedTech[playerName]) {
      g.state.ownedTech[playerName] = []
    }
    g.state.ownedTech[playerName].push(tile)
  })
}

function surfaceTile(game, defId) {
  game.testSetBreakpoint('initialization-complete', (g) => {
    t.surfaceTechTile(g, defId)
  })
}

describe('Rise of Ix shipping track', () => {
  test('Smuggling advances the freighter and does not pay the track', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      dennis: { hand: ['Dune, The Desert Planet'] },
    })
    game.run()

    t.choose(game, 'Agent Turn.Dune, The Desert Planet')
    t.choose(game, 'Smuggling')

    const dennis = game.players.byName('dennis')
    expect(dennis.freighterPosition).toBe(1)
    expect(dennis.solari).toBe(1)
    expect(dennis.spice).toBe(0)
    expect(dennis.troopsInGarrison).toBe(3)
  })

  test('a freighter on the starting space advances without a recall option', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      dennis: { hand: ['Dune, The Desert Planet'], intrigue: ['Expedite'], spice: 1 },
    })
    game.run()

    t.choose(game, 'Agent Turn.Dune, The Desert Planet')
    t.choose(game, 'Smuggling')

    expect(game.waiting.selectors[0].title).toBe('Move your Freighter')
    expect(t.currentChoices(game)).toEqual(['Advance'])

    t.choose(game, 'Advance')
    const dennis = game.players.byName('dennis')
    expect(dennis.freighterPosition).toBe(1)
    expect(dennis.solari).toBe(1)
    expect(dennis.spice).toBe(1)
  })

  test('with nothing else to decide, a freighter on the starting space just advances', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      dennis: { hand: ['Dune, The Desert Planet'] },
    })
    game.run()

    t.choose(game, 'Agent Turn.Dune, The Desert Planet')
    t.choose(game, 'Smuggling')

    const dennis = game.players.byName('dennis')
    expect(dennis.freighterPosition).toBe(1)
    expect(dennis.solari).toBe(1)
    expect(game.waiting.selectors[0].title).not.toBe('Move your Freighter')
  })

  test('version 8 still offers a recall from the starting space, and it pays nothing', () => {
    const game = t.fixture({ useRiseOfIx: true, version: 8 })
    t.setBoard(game, {
      dennis: { hand: ['Dune, The Desert Planet'] },
    })
    game.run()

    t.choose(game, 'Agent Turn.Dune, The Desert Planet')
    t.choose(game, 'Smuggling')
    expect(t.currentChoices(game)).toEqual(['Advance', 'Recall'])
    t.choose(game, 'Recall')

    const dennis = game.players.byName('dennis')
    expect(dennis.freighterPosition).toBe(0)
    expect(dennis.solari).toBe(1)
    expect(dennis.spice).toBe(0)
    expect(game.state.freighterReward).toBe(null)
    expect(game.waiting.selectors[0].title).not.toBe('Bottom of the Shipping track')
  })

  test('recalling from the lowest reward pays Dividends', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      dennis: { hand: ['Dune, The Desert Planet'] },
    })
    parkFreighter(game, 1)
    game.run()

    t.choose(game, 'Agent Turn.Dune, The Desert Planet')
    t.choose(game, 'Smuggling')
    t.choose(game, 'Recall')
    t.choose(game, 'Dividends')

    const dennis = game.players.byName('dennis')
    expect(dennis.freighterPosition).toBe(0)
    expect(dennis.solari).toBe(6)
    expect(game.players.byName('scott').solari).toBe(1)
    expect(game.players.byName('micah').solari).toBe(1)
  })

  test('the top of the track cannot advance', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      dennis: { hand: ['Dune, The Desert Planet'] },
    })
    parkFreighter(game, 3)
    surfaceTile(game, 'windtraps')
    game.run()

    t.choose(game, 'Agent Turn.Dune, The Desert Planet')
    t.choose(game, 'Smuggling')

    expect(game.waiting.selectors[0].title).toBe('Acquire Tech')
    expect(game.state.freighterReward).toEqual({ player: 'dennis', space: 3 })
    expect(t.currentChoices(game)).not.toContain('Advance')
  })

  test('recalling from the top buys a tile at a 2 spice discount, then the spaces below', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      dennis: { hand: ['Dune, The Desert Planet'], spice: 0 },
    })
    parkFreighter(game, 3)
    surfaceTile(game, 'windtraps')
    game.run()

    t.choose(game, 'Agent Turn.Dune, The Desert Planet')
    t.choose(game, 'Smuggling')
    expect(game.state.freighterReward).toEqual({ player: 'dennis', space: 3 })
    expect(game.players.byName('dennis').freighterPosition).toBe(3)
    expect(game.waiting.selectors[0].title).toBe('Acquire Tech')

    t.choose(game, 'Windtraps for 0 Spice')
    expect(game.state.freighterReward).toEqual({ player: 'dennis', space: 2 })
    expect(game.waiting.selectors[0].title).toBe('Shipping: +1 Influence')
    expect(game.players.byName('dennis').freighterPosition).toBe(3)

    t.choose(game, 'emperor')
    expect(game.state.freighterReward).toEqual({ player: 'dennis', space: 1 })
    expect(game.waiting.selectors[0].title).toBe('Bottom of the Shipping track')
    t.choose(game, '2 Spice')

    const dennis = game.players.byName('dennis')
    expect(dennis.freighterPosition).toBe(0)
    expect(game.state.freighterReward).toBe(null)
    expect(dennis.water).toBe(2)
    expect(dennis.spice).toBe(2)
    expect(dennis.troopsInGarrison).toBe(5)
    expect(dennis.getInfluence('emperor')).toBe(1)
    expect(game.state.ownedTech.dennis.map(tile => tile.definition.defId)).toEqual(['windtraps'])
  })

  test('Troop Transports deploys a shipping recruit from a non-combat space', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      dennis: { hand: ['Dune, The Desert Planet'], influence: { guild: 2 } },
    })
    parkFreighter(game, 2)
    giveTile(game, 'dennis', 'troop-transports')
    game.run()

    t.choose(game, 'Agent Turn.Dune, The Desert Planet')
    t.choose(game, 'Interstellar Shipping')
    t.choose(game, 'Recall')
    expect(game.waiting.selectors[0].title).toBe('Deploy shipping troops to the Conflict')
    expect(t.currentChoices(game)).toContain('Deploy 3 troop(s) to the Conflict')
    expect(t.currentChoices(game)).not.toContain('Deploy 4 troop(s) to the Conflict')
    t.choose(game, 'Deploy 3 troop(s) to the Conflict')
    expect(game.waiting.selectors[0].title).toBe('Shipping: +1 Influence')
    t.choose(game, 'fremen')
    t.choose(game, '2 Spice')

    const dennis = game.players.byName('dennis')
    expect(dennis.troopsInGarrison).toBe(3)
    expect(dennis.troopsInSupply).toBe(6)
    expect(game.state.conflict.deployedTroops.dennis).toBe(3)
    expect(dennis.freighterPosition).toBe(1)
  })

  test('a combat space deploys shipping troops at the end of the turn, once', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      dennis: { handExact: ['Landing Rights'] },
    })
    parkFreighter(game, 2)
    giveTile(game, 'dennis', 'troop-transports')
    game.run()

    t.choose(game, 'Agent Turn.Landing Rights')
    t.choose(game, 'Spice Refinery')
    t.choose(game, 'Landing Rights')
    t.choose(game, 'Recall')
    expect(game.waiting.selectors[0].title).toBe('Shipping: +1 Influence')
    t.choose(game, 'fremen')
    t.choose(game, '2 Spice')
    t.choose(game, 'Gain 2 Solari')

    expect(game.waiting.selectors[0].title).toBe('Deploy troops to the Conflict')
    expect(t.currentChoices(game)).toContain('Deploy 5 troop(s) from garrison')
    expect(t.currentChoices(game)).not.toContain('Deploy 6 troop(s) from garrison')
    t.choose(game, 'Deploy 5 troop(s) from garrison')

    const dennis = game.players.byName('dennis')
    expect(dennis.troopsInGarrison).toBe(1)
    expect(game.state.conflict.deployedTroops.dennis).toBe(5)
  })

  test('Freighter Fleet on a reveal turn deploys shipping troops with Troop Transports', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, { dennis: { handExact: ['Freighter Fleet'] } })
    parkFreighter(game, 2)
    giveTile(game, 'dennis', 'troop-transports')
    game.run()

    t.choose(game, 'Reveal Turn')
    t.choose(game, 'Recall')
    expect(game.waiting.selectors[0].title).toBe('Deploy shipping troops to the Conflict')
    t.choose(game, 'Deploy 3 troop(s) to the Conflict')
    t.choose(game, 'emperor')
    t.choose(game, '2 Spice')

    const dennis = game.players.byName('dennis')
    expect(dennis.troopsInGarrison).toBe(3)
    expect(dennis.troopsInSupply).toBe(6)
    expect(game.state.conflict.deployedTroops.dennis).toBe(3)
    expect(dennis.strength).toBe(6)
  })

  test('Freighter Fleet on a reveal turn leaves shipping troops in the garrison without Troop Transports', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, { dennis: { handExact: ['Freighter Fleet'] } })
    parkFreighter(game, 2)
    game.run()

    t.choose(game, 'Reveal Turn')
    t.choose(game, 'Recall')
    expect(game.waiting.selectors[0].title).toBe('Shipping: +1 Influence')
    t.choose(game, 'emperor')
    t.choose(game, '2 Spice')

    const dennis = game.players.byName('dennis')
    expect(dennis.troopsInGarrison).toBe(5)
    expect(game.state.conflict.deployedTroops.dennis || 0).toBe(0)
    expect(dennis.strength).toBe(0)
  })

  test('version 6 still lets the player choose the shipping reward order', () => {
    const game = t.fixture({ useRiseOfIx: true, version: 6 })
    t.setBoard(game, {
      dennis: { hand: ['Dune, The Desert Planet'], influence: { guild: 2 } },
    })
    parkFreighter(game, 2)
    game.run()

    t.choose(game, 'Agent Turn.Dune, The Desert Planet')
    t.choose(game, 'Interstellar Shipping')
    t.choose(game, 'Recall')
    expect(t.currentChoices(game)).toEqual(['Middle', 'Bottom'])

    t.choose(game, 'Bottom')
    expect(game.state.freighterReward).toEqual({ player: 'dennis', space: 1 })
    const spiceBefore = game.players.byName('dennis').spice
    t.choose(game, '2 Spice')
    expect(game.players.byName('dennis').spice).toBe(spiceBefore + 2)
    expect(game.waiting.selectors[0].title).toBe('Shipping: +1 Influence')

    t.choose(game, 'fremen')
    t.choose(game, 'Advance')

    const dennis = game.players.byName('dennis')
    expect(dennis.getInfluence('fremen')).toBe(1)
    expect(dennis.freighterPosition).toBe(1)
  })

  test('Interstellar Shipping moves the freighter twice', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      dennis: { hand: ['Dune, The Desert Planet'], influence: { guild: 2 } },
    })
    game.run()

    t.choose(game, 'Agent Turn.Dune, The Desert Planet')
    t.choose(game, 'Interstellar Shipping')
    expect(game.players.byName('dennis').freighterPosition).toBe(1)
    t.choose(game, 'Advance')

    expect(game.players.byName('dennis').freighterPosition).toBe(2)
    expect(game.players.byName('dennis').solari).toBe(0)
  })
})
