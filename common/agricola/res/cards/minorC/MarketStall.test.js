const t = require('../../../testutil_v2.js')

describe('Market Stall (c054)', () => {
  test('playing the card removes 1 unused stable and still allows building', () => {
    const game = t.fixture({ cardSets: ['minorC', 'minorImprovementA', 'test'] })
    t.setBoard(game, {
      firstPlayer: 'dennis',
      dennis: {
        hand: ['market-stall-c054'],
        wood: 2,
      },
    })
    game.run()

    t.choose(game, 'Meeting Place')
    t.choose(game, 'Minor Improvement.Market Stall')
    t.choose(game, 'Day Laborer')
    t.choose(game, 'Farm Expansion')
    t.choose(game, 'Build Stable')
    t.action(game, 'build-stable', { row: 1, col: 1 })

    const dennis = game.players.byName('dennis')
    expect(dennis.removedStables).toBe(1)
    expect(dennis.getStablesInSupply()).toBe(2)

    t.testBoard(game, {
      dennis: {
        food: 1,
        wood: 0,
        hand: [],
        minorImprovements: ['market-stall-c054'],
        farmyard: {
          stables: [{ row: 1, col: 1 }],
        },
      },
    })
  })

  test('spending the last unused stable blocks further building', () => {
    const game = t.fixture({ cardSets: ['minorC', 'minorImprovementA', 'test'] })
    t.setBoard(game, {
      firstPlayer: 'dennis',
      dennis: {
        hand: ['market-stall-c054'],
        wood: 2,
        farmyard: {
          stables: [
            { row: 2, col: 0 },
            { row: 2, col: 1 },
            { row: 0, col: 1 },
          ],
        },
      },
    })
    game.run()

    t.choose(game, 'Meeting Place')
    t.choose(game, 'Minor Improvement.Market Stall')
    t.choose(game, 'Day Laborer')
    t.choose(game, 'Farm Expansion')

    const dennis = game.players.byName('dennis')
    expect(dennis.removedStables).toBe(1)
    expect(dennis.getStablesInSupply()).toBe(0)

    t.testBoard(game, {
      currentPlayer: 'micah',
      dennis: {
        food: 1,
        wood: 2,
        hand: [],
        minorImprovements: ['market-stall-c054'],
        farmyard: {
          stables: [
            { row: 2, col: 0 },
            { row: 2, col: 1 },
            { row: 0, col: 1 },
          ],
        },
      },
    })
  })

  test('cannot be played when every stable is already built or removed', () => {
    const game = t.fixture({ cardSets: ['minorC', 'minorImprovementA', 'test'] })
    t.setBoard(game, {
      firstPlayer: 'dennis',
      dennis: {
        hand: ['market-stall-c054', 'test-minor-1'],
        farmyard: {
          stables: [
            { row: 2, col: 0 },
            { row: 2, col: 1 },
            { row: 0, col: 1 },
            { row: 1, col: 1 },
          ],
        },
      },
    })
    game.run()

    t.choose(game, 'Meeting Place')
    const minorGroup = game.waiting.selectors[0].choices.find(choice => choice.title === 'Minor Improvement')
    expect(minorGroup.choices).toEqual(['Test Minor 1'])
    t.choose(game, 'Do not play an improvement')

    t.testBoard(game, {
      dennis: {
        food: 1,
        hand: ['market-stall-c054', 'test-minor-1'],
        minorImprovements: [],
        farmyard: {
          stables: [
            { row: 2, col: 0 },
            { row: 2, col: 1 },
            { row: 0, col: 1 },
            { row: 1, col: 1 },
          ],
        },
      },
    })
  })

  test('exchange 1 grain and 1 fence for 5 food during harvest', () => {
    const game = t.fixture({ cardSets: ['minorC', 'minorImprovementA', 'test'] })
    t.setBoard(game, {
      round: 4,
      firstPlayer: 'dennis',
      dennis: {
        minorImprovements: ['market-stall-c054'],
        grain: 2,
        food: 4,
        farmyard: {
          pastures: [{ spaces: [{ row: 0, col: 2 }, { row: 0, col: 3 }] }],
        },
      },
      micah: {
        food: 4,
      },
    })
    game.run()

    // Play 4 actions to reach harvest
    t.choose(game, 'Day Laborer')   // dennis: +2 food → 6
    t.choose(game, 'Forest')        // micah
    t.choose(game, 'Grain Seeds')   // dennis: +1 grain → 3
    t.choose(game, 'Clay Pit')      // micah

    // Harvest: field phase → Market Stall triggers after field phase
    t.choose(game, 'Exchange 1 grain and 1 fence for 5 food')

    // Feeding phase: need 4 food (2 workers × 2)
    // food: 4 + 2 (DL) + 5 (Market Stall) = 11 - 4 (feed) = 7
    // grain: 2 + 1 (GS) - 1 (Market Stall) = 2
    t.testBoard(game, {
      dennis: {
        food: 7,
        grain: 2,
        minorImprovements: ['market-stall-c054'],
        farmyard: {
          pastures: [{ spaces: [{ row: 0, col: 2 }, { row: 0, col: 3 }] }],
        },
      },
    })
  })
})
