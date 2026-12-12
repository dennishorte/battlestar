const t = require('../../../testutil_v2.js')

describe('Village Peasant', () => {
  // Card text: "At the start of scoring, you get a number of vegetables
  // equal to the smallest of the numbers of major improvements, minor
  // improvements, and occupations you have."

  test('scores the vegetables it gives when none are planted', () => {
    // 1 major, 2 minors, 2 occupations → 1 vegetable
    // 0 vegetables is -1, 1 vegetable is +1, so the category gains 2
    // Base -14, fireplace +1, vegetable category +2 → -11
    // The vegetable is not in the supply until the game ends.
    const game = t.fixture({ cardSets: ['occupationB', 'test'] })
    t.setBoard(game, {
      round: 1,
      dennis: {
        occupations: ['village-peasant-b133', 'test-occupation-1'],
        minorImprovements: ['test-minor-1', 'test-minor-2'],
        majorImprovements: ['fireplace-2'],
      },
    })
    game.run()

    t.testBoard(game, {
      dennis: {
        score: -11,
        vegetables: 0,
        occupations: ['village-peasant-b133', 'test-occupation-1'],
        minorImprovements: ['test-minor-1', 'test-minor-2'],
        majorImprovements: ['fireplace-2'],
      },
    })
    expect(game.players.byName('dennis').vegetables).toBe(0)
    expect(game.players.byName('dennis').getScoreBreakdown().vegetables).toEqual({ count: 1, points: 1 })
    expect(game.players.byName('dennis').vegetables).toBe(0)
  })

  test('gives nothing when one of the three counts is zero', () => {
    const game = t.fixture({ cardSets: ['occupationB', 'test'] })
    t.setBoard(game, {
      round: 1,
      dennis: {
        occupations: ['village-peasant-b133', 'test-occupation-1'],
        minorImprovements: ['test-minor-1'],
      },
    })
    game.run()

    t.testBoard(game, {
      dennis: {
        score: -14,
        vegetables: 0,
        occupations: ['village-peasant-b133', 'test-occupation-1'],
        minorImprovements: ['test-minor-1'],
      },
    })
  })

  test('counts vegetables already planted, and stops at 4 points', () => {
    // 4 vegetables in a field already score 4. One more does not add a point.
    // The planted vegetables stay in the field. The new one is not in the supply yet.
    const game = t.fixture({ cardSets: ['occupationB', 'test'] })
    t.setBoard(game, {
      round: 1,
      dennis: {
        occupations: ['village-peasant-b133', 'test-occupation-1'],
        minorImprovements: ['test-minor-1', 'test-minor-2'],
        majorImprovements: ['fireplace-2'],
        farmyard: {
          fields: [{ row: 2, col: 0, crop: 'vegetables', cropCount: 4 }],
        },
      },
    })
    game.run()

    // fields -1, pastures -1, grain -1, vegetables +4, sheep -1, boar -1, cattle -1 = -2
    // family +6, unused 12 spaces -12, fireplace +1 → -7
    t.testBoard(game, {
      dennis: {
        score: -7,
        vegetables: 0,
        occupations: ['village-peasant-b133', 'test-occupation-1'],
        minorImprovements: ['test-minor-1', 'test-minor-2'],
        majorImprovements: ['fireplace-2'],
        farmyard: {
          fields: [{ row: 2, col: 0, crop: 'vegetables', cropCount: 4 }],
        },
      },
    })
    const dennis = game.players.byName('dennis')
    expect(dennis.getScoreBreakdown().vegetables).toEqual({ count: 5, points: 4 })
    expect(dennis.vegetables).toBe(0)
  })

  test('puts the vegetables in the supply when the game ends', () => {
    const game = t.fixture({ cardSets: ['occupationB', 'test'] })
    t.setBoard(game, {
      round: 14,
      firstPlayer: 'dennis',
      dennis: {
        occupations: ['village-peasant-b133', 'test-occupation-1'],
        minorImprovements: ['test-minor-1', 'test-minor-2'],
        majorImprovements: ['fireplace-2'],
        food: 10,
      },
      micah: {
        food: 10,
      },
    })
    game.run()

    t.choose(game, 'Day Laborer')
    t.choose(game, 'Forest')
    t.choose(game, 'Clay Pit')
    t.choose(game, 'Grain Seeds')

    // Same score as the empty-farm case: the 1 vegetable is now real.
    t.testBoard(game, {
      dennis: {
        score: -11,
        vegetables: 1,
        food: 8,
        clay: 1,
        occupations: ['village-peasant-b133', 'test-occupation-1'],
        minorImprovements: ['test-minor-1', 'test-minor-2'],
        majorImprovements: ['fireplace-2'],
      },
    })
    expect(game.players.byName('dennis').vegetables).toBe(1)
  })
}
)
