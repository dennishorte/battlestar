'use strict'

const t = require('../../../../testutil')
const card = require('./negotiated-withdrawal.js')

describe("negotiated-withdrawal", () => {
  test('data', () => {
    expect(card.id).toBe("negotiated-withdrawal")
    expect(card.name).toBe("Negotiated Withdrawal")
    expect(card.source).toBe("Rise of Ix")
    expect(card.compatibility).toBe("All")
  })

  test('reveal: retreat 3 troops for +1 Influence', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      dennis: {
        handExact: ['Negotiated Withdrawal'],
        troopsInGarrison: 0,
      },
      conflict: { deployedTroops: { dennis: 3 } },
    })
    game.run()

    t.choose(game, 'Reveal Turn')
    t.choose(game, 'Retreat 3 units for +1 Influence')
    t.choose(game, 'fremen')

    const dennis = game.players.byName('dennis')
    expect(game.state.conflict.deployedTroops.dennis).toBe(0)
    expect(dennis.troopsInGarrison).toBe(3)
    expect(dennis.getInfluence('fremen')).toBe(1)
  })

  test('reveal: can retreat a mix of troops and dreadnoughts', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      dennis: {
        handExact: ['Negotiated Withdrawal'],
        troopsInGarrison: 0,
        dreadnoughtsInConflict: 1,
        dreadnoughtsInGarrison: 0,
        dreadnoughtsInSupply: 1,
      },
      conflict: { deployedTroops: { dennis: 2 } },
    })
    game.run()

    t.choose(game, 'Reveal Turn')
    t.choose(game, 'Retreat 3 units for +1 Influence')
    t.choose(game, 'Retreat a dreadnought')
    t.choose(game, 'fremen')

    const dennis = game.players.byName('dennis')
    expect(game.state.conflict.deployedTroops.dennis).toBe(0)
    expect(dennis.troopsInGarrison).toBe(2)
    expect(dennis.dreadnoughtsInConflict).toBe(0)
    expect(dennis.dreadnoughtsInGarrison).toBe(1)
    expect(dennis.getInfluence('fremen')).toBe(1)
  })

  test('reveal: sandworms count as units and can retreat', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      dennis: {
        handExact: ['Negotiated Withdrawal'],
        troopsInGarrison: 0,
      },
      conflict: {
        deployedTroops: { dennis: 2 },
        deployedSandworms: { dennis: 1 },
      },
    })
    game.run()

    t.choose(game, 'Reveal Turn')
    t.choose(game, 'Retreat 3 units for +1 Influence')
    t.choose(game, 'Retreat a sandworm')
    t.choose(game, 'fremen')

    const dennis = game.players.byName('dennis')
    expect(game.state.conflict.deployedTroops.dennis).toBe(0)
    expect(game.state.conflict.deployedSandworms.dennis).toBe(0)
    expect(dennis.troopsInGarrison).toBe(2)
    expect(dennis.getInfluence('fremen')).toBe(1)
  })
})
