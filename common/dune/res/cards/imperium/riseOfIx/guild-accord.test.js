'use strict'

const t = require('../../../../testutil')
const card = require('./guild-accord.js')

describe("guild-accord", () => {
  test('data', () => {
    expect(card.id).toBe("guild-accord")
    expect(card.name).toBe("Guild Accord")
    expect(card.source).toBe("Rise of Ix")
    expect(card.compatibility).toBe("All")
  })

  test('Heighliner costs 3 Spice when sent with Guild Accord', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      dennis: {
        handExact: ['Guild Accord'],
        spice: 3,
        troopsInSupply: 9,
        troopsInGarrison: 3,
      },
    })
    game.run()

    t.choose(game, 'Agent Turn.Guild Accord')
    expect(t.currentChoices(game)).toContain('Heighliner')
    t.choose(game, 'Heighliner')
    t.choose(game, 'Guild Accord')
    t.choose(game, 'Deploy 0 troop(s) from garrison')

    const dennis = game.players.byName('dennis')
    expect(dennis.spice).toBe(0)
    expect(game.state.boardSpaces.heighliner).toContain('dennis')
    expect(dennis.getInfluence('guild')).toBe(1)
  })

  test('Heighliner still costs 5 Spice without Guild Accord', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      dennis: { spice: 3 },
    })
    game.run()

    t.choose(game, 'Agent Turn.Diplomacy')
    expect(t.currentChoices(game)).not.toContain('Heighliner')
  })

  test('Guild Accord leaves 2 Spice when paying from 5', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      dennis: {
        handExact: ['Guild Accord'],
        spice: 5,
        troopsInSupply: 9,
        troopsInGarrison: 3,
      },
    })
    game.run()

    t.choose(game, 'Agent Turn.Guild Accord')
    t.choose(game, 'Heighliner')
    t.choose(game, 'Guild Accord')
    t.choose(game, 'Deploy 0 troop(s) from garrison')

    expect(game.players.byName('dennis').spice).toBe(2)
  })
})
