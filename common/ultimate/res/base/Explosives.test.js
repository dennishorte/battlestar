Error.stackTraceLimit = 100

const t = require('../../testutil.js')

describe('Explosives', () => {

  test('dogma', () => {
    const game = t.fixtureFirstPlayer()
    t.setBoard(game, {
      dennis: {
        red: ['Explosives'],
      },
      micah: {
        hand: ['The Wheel']
      },
      decks: {
        base: {
          7: ['Bicycle'],
        }
      }
    })

    let request
    request = game.run()
    request = t.choose(game, 'Dogma.Explosives')
    // The Wheel is the only card in hand, so it is transferred without asking.

    t.testIsSecondPlayer(game)
    t.testBoard(game, {
      dennis: {
        red: ['Explosives'],
        hand: ['The Wheel'],
      },
      micah: {
        hand: ['Bicycle'],
      }
    })
  })

  test('dogma: version 6 still asks when the whole hand is transferred', () => {
    const game = t.fixtureFirstPlayer({ version: 6 })
    t.setBoard(game, {
      dennis: {
        red: ['Explosives'],
      },
      micah: {
        hand: ['Agriculture', 'Construction', 'Gunpowder'],
      },
      decks: {
        base: {
          7: ['Bicycle'],
        },
      },
    })

    let request = game.run()
    request = t.choose(game, 'Dogma.Explosives')
    request = t.choose(game, 'Gunpowder')
    request = t.choose(game, 'Construction')
    request = t.choose(game, 'Agriculture')

    t.testIsSecondPlayer(game)
    t.testBoard(game, {
      dennis: {
        red: ['Explosives'],
        hand: ['Agriculture', 'Construction', 'Gunpowder'],
      },
      micah: {
        hand: ['Bicycle'],
      },
    })
  })

  test('dogma: whole hand is transferred without asking', () => {
    const game = t.fixtureFirstPlayer({ version: 7 })
    t.setBoard(game, {
      dennis: {
        red: ['Explosives'],
      },
      micah: {
        hand: ['Agriculture', 'Construction', 'Gunpowder'],
      },
      decks: {
        base: {
          7: ['Bicycle'],
        },
      },
    })

    let request = game.run()
    request = t.choose(game, 'Dogma.Explosives')

    t.testIsSecondPlayer(game)
    t.testBoard(game, {
      dennis: {
        red: ['Explosives'],
        hand: ['Agriculture', 'Construction', 'Gunpowder'],
      },
      micah: {
        hand: ['Bicycle'],
      },
    })
  })

  test('dogma (test 2)', () => {
    const game = t.fixtureFirstPlayer()
    t.setBoard(game, {
      dennis: {
        red: ['Explosives'],
      },
      micah: {
        hand: ['The Wheel', 'Tools', 'Canning', 'Bicycle'],
      },
    })

    let request
    request = game.run()
    request = t.choose(game, 'Dogma.Explosives')
    request = t.choose(game, 'Bicycle')
    request = t.choose(game, 'Canning')
    request = t.choose(game, 'The Wheel')

    t.testIsSecondPlayer(game)
    t.testBoard(game, {
      dennis: {
        red: ['Explosives'],
        hand: ['The Wheel', 'Bicycle', 'Canning'],
      },
      micah: {
        hand: ['Tools'],
      }
    })
  })

})
