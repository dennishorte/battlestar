const t = require('../testutil')

function surfaceTile(game, defId) {
  game.testSetBreakpoint('initialization-complete', (g) => {
    t.surfaceTechTile(g, defId)
  })
}

describe('Rise of Ix tech purchase', () => {

  test('Tech Negotiation buys the top tile at a 1 spice discount', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, { dennis: { hand: ['Dagger'], spice: 0 } })
    surfaceTile(game, 'artillery')
    game.run()

    t.choose(game, 'Agent Turn.Dagger')
    t.choose(game, 'Acquire Tech at a 1 spice discount')
    const artillery = game.waiting.selectors[0].choices.find(choice => choice.defId === 'artillery')
    expect(artillery.kind).toBe('tech-card')
    expect(artillery.meta).toEqual({ cost: 0, payWith: 'spice', negotiators: 0 })
    t.choose(game, 'Artillery for 0 Spice')

    const dennis = game.players.byName('dennis')
    expect(dennis.spice).toBe(0)
    expect(game.state.ownedTech.dennis.map(tile => tile.definition.defId)).toEqual(['artillery'])
    expect(game.state.techRow.some(tile => tile.definition.defId === 'artillery')).toBe(false)
  })

  test('a Negotiator lowers the spice cost and returns to the supply', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, { dennis: { hand: ['Dagger'], solari: 3, spice: 0 } })
    surfaceTile(game, 'artillery')
    game.testSetBreakpoint('initialization-complete', (g) => {
      g.players.byName('dennis').setCounter('negotiators', 1, { silent: true })
      g.players.byName('dennis').setCounter('troopsInSupply', 8, { silent: true })
    })
    game.run()

    t.choose(game, 'Agent Turn.Dagger')
    t.choose(game, 'Dreadnought')
    t.choose(game, 'Do not commission')
    t.choose(game, 'Artillery for 0 Spice, return 1 Negotiator')

    const dennis = game.players.byName('dennis')
    expect(game.state.ownedTech.dennis.map(tile => tile.name)).toEqual(['Artillery'])
    expect(dennis.negotiators).toBe(0)
    expect(dennis.troopsInSupply).toBe(9)
    expect(dennis.dreadnoughtsInSupply).toBe(2)
  })

  test('buying Windtraps pays its acquire effect', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, { dennis: { hand: ['Dagger'], solari: 3, spice: 2 } })
    surfaceTile(game, 'windtraps')
    game.run()

    t.choose(game, 'Agent Turn.Dagger')
    t.choose(game, 'Dreadnought')
    t.choose(game, 'Do not commission')
    t.choose(game, 'Windtraps for 2 Spice')

    const dennis = game.players.byName('dennis')
    expect(dennis.spice).toBe(0)
    expect(dennis.water).toBe(2)
    expect(game.state.ownedTech.dennis.map(tile => tile.name)).toEqual(['Windtraps'])
  })

  test('buying Chaumurky draws two Intrigue cards', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, { dennis: { hand: ['Dagger'], solari: 3, spice: 4 } })
    surfaceTile(game, 'chaumurky')
    game.run()

    const intrigueBefore = game.zones.byId('dennis.intrigue').cardlist().length

    t.choose(game, 'Agent Turn.Dagger')
    t.choose(game, 'Dreadnought')
    t.choose(game, 'Do not commission')
    t.choose(game, 'Chaumurky for 4 Spice')
    // A drawn Plot can pause before the turn continues.
    if (t.currentChoices(game).includes('Continue')) {
      t.choose(game, 'Continue')
    }

    const dennis = game.players.byName('dennis')
    expect(dennis.spice).toBe(0)
    expect(game.zones.byId('dennis.intrigue').cardlist()).toHaveLength(intrigueBefore + 2)
    expect(game.state.ownedTech.dennis.map(tile => tile.name)).toEqual(['Chaumurky'])
  })

  test('buying a tile draws the next one from the single pile', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, { dennis: { hand: ['Dagger'], spice: 0 } })
    const seen = {}
    game.testSetBreakpoint('initialization-complete', (g) => {
      t.surfaceTechTile(g, 'artillery')
      seen.at = g.state.techRow.findIndex(tile => tile.definition.defId === 'artillery')
      seen.next = g.state.techPile[0].definition.defId
      seen.pile = g.state.techPile.length
      seen.row = g.state.techRow.map(tile => tile.definition.defId)
    })
    game.run()

    t.choose(game, 'Agent Turn.Dagger')
    t.choose(game, 'Acquire Tech at a 1 spice discount')
    t.choose(game, 'Artillery for 0 Spice')

    const row = game.state.techRow.map(tile => tile.definition.defId)
    expect(game.state.techRow).toHaveLength(3)
    expect(row[seen.at]).toBe(seen.next)
    expect(game.state.techPile).toHaveLength(seen.pile - 1)
    expect(row.filter(id => id !== seen.next)).toEqual(seen.row.filter(id => id !== 'artillery'))
    expect(game.state.techStacks.flat()).toHaveLength(0)
  })

  test('the row shrinks once the pile is empty', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, { dennis: { hand: ['Dagger'], spice: 0 } })
    game.testSetBreakpoint('initialization-complete', (g) => {
      const tiles = [...g.state.techRow, ...g.state.techPile]
      g.state.techRow = ['artillery', 'minimic-film', 'spy-satellites'].map(defId => {
        return tiles.find(tile => tile.definition.defId === defId)
      })
      g.state.techPile = []
    })
    game.run()

    t.choose(game, 'Agent Turn.Dagger')
    t.choose(game, 'Acquire Tech at a 1 spice discount')
    t.choose(game, 'Artillery for 0 Spice')

    expect(game.state.techRow.map(tile => tile.definition.defId)).toEqual([
      'minimic-film',
      'spy-satellites',
    ])
    expect(game.state.techPile).toHaveLength(0)
  })

  test('an older game leaves an empty tech stack empty', () => {
    const game = t.fixture({ useRiseOfIx: true, version: 7 })
    t.setBoard(game, { dennis: { hand: ['Dagger'], spice: 0 } })
    isolateArtillery(game)
    game.run()

    t.choose(game, 'Agent Turn.Dagger')
    t.choose(game, 'Acquire Tech at a 1 spice discount')
    t.choose(game, 'Artillery for 0 Spice')

    expect(game.state.techStacks[0]).toHaveLength(0)
    expect(game.state.techStacks.filter(stack => stack.length > 0)).toHaveLength(2)
  })
})

function isolateArtillery(game) {
  const layout = { remaining: 0, keptTops: [] }
  game.testSetBreakpoint('initialization-complete', (g) => {
    let artillery = null
    for (const stack of g.state.techStacks) {
      const index = stack.findIndex(tile => tile.definition.defId === 'artillery')
      if (index >= 0) {
        artillery = stack.splice(index, 1)[0]
      }
    }
    g.state.techStacks[0] = [artillery]
    layout.remaining = g.state.techStacks.reduce((sum, stack) => sum + stack.length, 0)
    layout.keptTops = g.state.techStacks.slice(1).map(stack => stack[0].definition.defId)
  })
  return layout
}
