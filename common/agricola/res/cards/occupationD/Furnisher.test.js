const t = require('../../../testutil_v2.js')

describe('Furnisher', () => {
  test('gives 2 wood when played', () => {
    const game = t.fixture({ cardSets: ['occupationD'] })
    t.setBoard(game, {
      firstPlayer: 'dennis',
      dennis: {
        hand: ['furnisher-d096'],
      },
    })
    game.run()

    t.choose(game, 'Lessons A')
    t.choose(game, 'Furnisher')

    t.testBoard(game, {
      currentPlayer: 'micah',
      dennis: {
        wood: 2,
        occupations: ['furnisher-d096'],
      },
    })
  })

  test('after building a room, plays a minor improvement for 1 wood less', () => {
    const game = t.fixture({ cardSets: ['occupationD', 'minorA'] })
    t.setBoard(game, {
      actionSpaces: ['Farm Expansion', 'Day Laborer'],
      firstPlayer: 'dennis',
      dennis: {
        occupations: ['furnisher-d096'],
        roomType: 'wood',
        wood: 5, // exactly one wood room; Handplow is free only with the discount
        reed: 2,
        hand: ['handplow-a019'],
      },
      micah: { food: 10 },
    })
    game.run()

    t.choose(game, 'Farm Expansion')
    t.choose(game, 'Build Room')
    t.choose(game, '0,1')
    t.choose(game, 'Minor Improvement.Handplow')

    t.testBoard(game, {
      dennis: {
        wood: 0,
        reed: 0,
        occupations: ['furnisher-d096'],
        minorImprovements: ['handplow-a019'],
        roomType: 'wood',
        farmyard: {
          rooms: [{ row: 0, col: 0 }, { row: 1, col: 0 }, { row: 0, col: 1 }],
        },
      },
    })
  })

  test('reduces a 2 wood improvement by exactly 1 wood', () => {
    const game = t.fixture({ cardSets: ['occupationD', 'minorA'] })
    t.setBoard(game, {
      actionSpaces: ['Farm Expansion', 'Day Laborer'],
      firstPlayer: 'dennis',
      dennis: {
        occupations: ['furnisher-d096'],
        wood: 6, // 5 for the room, 1 left for Manger (normally 2 wood)
        reed: 2,
        hand: ['manger-a032'],
      },
      micah: { food: 10 },
    })
    game.run()

    t.choose(game, 'Farm Expansion')
    t.choose(game, 'Build Room')
    t.choose(game, '0,1')
    t.choose(game, 'Minor Improvement.Manger')

    t.testBoard(game, {
      dennis: {
        wood: 0,
        occupations: ['furnisher-d096'],
        minorImprovements: ['manger-a032'],
        farmyard: {
          rooms: [{ row: 0, col: 0 }, { row: 1, col: 0 }, { row: 0, col: 1 }],
        },
      },
    })
  })

  test('can build a major improvement for 1 wood less', () => {
    const game = t.fixture({ cardSets: ['occupationD', 'minorA'] })
    t.setBoard(game, {
      actionSpaces: ['Farm Expansion', 'Day Laborer'],
      firstPlayer: 'dennis',
      dennis: {
        occupations: ['furnisher-d096'],
        wood: 6, // 5 for the room, 1 left; Joinery is 2 wood + 2 stone
        reed: 2,
        stone: 2,
      },
      micah: { food: 10 },
    })
    game.run()

    t.choose(game, 'Farm Expansion')
    t.choose(game, 'Build Room')
    t.choose(game, '0,1')
    t.choose(game, 'Major Improvement.Joinery (joinery)')

    t.testBoard(game, {
      dennis: {
        wood: 0,
        stone: 0,
        occupations: ['furnisher-d096'],
        majorImprovements: ['joinery'],
        farmyard: {
          rooms: [{ row: 0, col: 0 }, { row: 1, col: 0 }, { row: 0, col: 1 }],
        },
      },
    })
  })

  test('can play an improvement that costs no wood', () => {
    const game = t.fixture({ cardSets: ['occupationD', 'minorA'] })
    t.setBoard(game, {
      actionSpaces: ['Farm Expansion', 'Day Laborer'],
      firstPlayer: 'dennis',
      dennis: {
        occupations: ['furnisher-d096'],
        wood: 5,
        reed: 2,
        clay: 1,
        hand: ['drinking-trough-a012'],
      },
      micah: { food: 10 },
    })
    game.run()

    t.choose(game, 'Farm Expansion')
    t.choose(game, 'Build Room')
    t.choose(game, '0,1')
    t.choose(game, 'Minor Improvement.Drinking Trough')

    t.testBoard(game, {
      dennis: {
        clay: 0,
        occupations: ['furnisher-d096'],
        minorImprovements: ['drinking-trough-a012'],
        farmyard: {
          rooms: [{ row: 0, col: 0 }, { row: 1, col: 0 }, { row: 0, col: 1 }],
        },
      },
    })
  })

  test('can skip, and a later improvement action pays full wood cost', () => {
    const game = t.fixture({ cardSets: ['occupationD', 'minorA'] })
    t.setBoard(game, {
      actionSpaces: ['Farm Expansion', 'Major Improvement', 'Day Laborer', 'Forest'],
      firstPlayer: 'dennis',
      dennis: {
        occupations: ['furnisher-d096'],
        wood: 6, // 5 for the room, 1 left — Handplow's full price
        reed: 2,
        hand: ['handplow-a019'],
      },
      micah: { food: 10 },
    })
    game.run()

    t.choose(game, 'Farm Expansion')
    t.choose(game, 'Build Room')
    t.choose(game, '0,1')
    t.choose(game, 'Do not play an improvement')

    t.choose(game, 'Day Laborer')

    t.choose(game, 'Major Improvement')
    t.choose(game, 'Minor Improvement.Handplow')

    t.testBoard(game, {
      dennis: {
        wood: 0,
        occupations: ['furnisher-d096'],
        minorImprovements: ['handplow-a019'],
        farmyard: {
          rooms: [{ row: 0, col: 0 }, { row: 1, col: 0 }, { row: 0, col: 1 }],
        },
      },
    })
  })

  test('offers the improvement once per room when several rooms are built at once', () => {
    const game = t.fixture({ cardSets: ['occupationD', 'minorA'] })
    t.setBoard(game, {
      actionSpaces: ['Farm Expansion', 'Day Laborer', 'Forest'],
      firstPlayer: 'dennis',
      dennis: {
        occupations: ['furnisher-d096'],
        minorImprovements: ['carpenters-hammer-a014'],
        // 2 wood rooms with Carpenter's Hammer: 8 wood + 2 reed
        wood: 8,
        reed: 2,
        hand: ['handplow-a019'],
        farmyard: {
          rooms: [{ row: 2, col: 0 }],
        },
      },
      micah: { food: 10 },
    })
    game.run()

    t.choose(game, 'Farm Expansion')
    t.choose(game, 'Build 2 Rooms')
    t.choose(game, '0,1')
    t.choose(game, '1,1')
    t.choose(game, 'Do not play an improvement')
    t.choose(game, 'Minor Improvement.Handplow')

    t.testBoard(game, {
      dennis: {
        wood: 0,
        reed: 0,
        occupations: ['furnisher-d096'],
        minorImprovements: ['carpenters-hammer-a014', 'handplow-a019'],
        farmyard: {
          rooms: [
            { row: 0, col: 0 },
            { row: 0, col: 1 },
            { row: 1, col: 0 },
            { row: 1, col: 1 },
            { row: 2, col: 0 },
          ],
        },
      },
    })
  })
})
