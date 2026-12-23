'use strict'

const t = require('../../../testutil.js')
const card = require('./calculating.js')

describe("calculating", () => {
  test('data', () => {
    expect(card.id).toBe("calculating")
    expect(card.name).toBe("Calculating")
    expect(card.source).toBe("Bloodlines")
    expect(card.compatibility).toBe("All")
  })

  test('pays 1 Solari per unit type, including a dreadnought', () => {
    const game = t.fixture({ useBloodlines: true, useRiseOfIx: true })
    t.setBoard(game, {
      dennis: {
        intrigue: ['Calculating'],
        solari: 0,
        dreadnoughtsInConflict: 1,
        dreadnoughtsInGarrison: 0,
        dreadnoughtsInSupply: 1,
      },
      conflict: {
        deployedTroops: { dennis: 1 },
        deployedSandworms: { dennis: 1 },
      },
    })
    game.run()

    t.playPlot(game, 'Calculating')

    expect(game.players.byName('dennis').solari).toBe(3)
  })
})
