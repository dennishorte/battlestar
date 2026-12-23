'use strict'

const t = require('../../../../testutil')
const card = require('./imperial-throneship.js')

describe("imperial-throneship", () => {
  test('data', () => {
    expect(card.id).toBe("imperial-throneship")
    expect(card.name).toBe("Imperial Throneship")
    expect(card.source).toBe("Bloodlines")
    expect(card.compatibility).toBe("All")
  })

  test('reveal: 4 garrisoned units including dreadnoughts pays the bonus', () => {
    const game = t.fixture({ useBloodlines: true, useRiseOfIx: true })
    t.setBoard(game, {
      dennis: {
        handExact: ['Imperial Throneship'],
        troopsInGarrison: 2,
        dreadnoughtsInGarrison: 2,
        dreadnoughtsInSupply: 0,
        solari: 0,
      },
    })
    game.run()

    t.choose(game, 'Reveal Turn')

    const dennis = game.players.byName('dennis')
    expect(dennis.getCounter('persuasion')).toBe(3)
    expect(dennis.solari).toBe(3)
  })

  test('reveal: 3 garrisoned troops and no dreadnoughts pays nothing extra', () => {
    const game = t.fixture({ useBloodlines: true, useRiseOfIx: true })
    t.setBoard(game, {
      dennis: {
        handExact: ['Imperial Throneship'],
        troopsInGarrison: 3,
        dreadnoughtsInGarrison: 0,
        solari: 0,
      },
    })
    game.run()

    t.choose(game, 'Reveal Turn')

    const dennis = game.players.byName('dennis')
    expect(dennis.getCounter('persuasion')).toBe(2)
    expect(dennis.solari).toBe(0)
  })
})
