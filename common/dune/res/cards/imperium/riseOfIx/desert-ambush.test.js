'use strict'

const t = require('../../../../testutil')
const card = require('./desert-ambush.js')

describe("desert-ambush", () => {
  test('data', () => {
    expect(card.id).toBe("desert-ambush")
    expect(card.name).toBe("Desert Ambush")
    expect(card.source).toBe("Rise of Ix")
    expect(card.compatibility).toBe("All")
  })

  test('forces an enemy troop to retreat for each troop deployed', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      dennis: { handExact: ['Desert Ambush'] },
      conflict: { deployedTroops: { micah: 2 } },
    })
    game.run()

    t.choose(game, 'Agent Turn.Desert Ambush')
    t.choose(game, 'Imperial Basin')
    t.choose(game, 'Desert Ambush')
    t.choose(game, 'Deploy 1 troop(s) from garrison')
    t.choose(game, 'micah')

    expect(game.state.conflict.deployedTroops.dennis).toBe(1)
    expect(game.state.conflict.deployedTroops.micah).toBe(1)
    expect(game.players.byName('micah').troopsInGarrison).toBe(4)
  })

  test('can force an enemy dreadnought to retreat', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      dennis: { handExact: ['Desert Ambush'] },
      micah: { dreadnoughtsInConflict: 1, dreadnoughtsInGarrison: 0, dreadnoughtsInSupply: 1 },
    })
    game.run()

    t.choose(game, 'Agent Turn.Desert Ambush')
    t.choose(game, 'Imperial Basin')
    t.choose(game, 'Desert Ambush')
    t.choose(game, 'Deploy 1 troop(s) from garrison')
    t.choose(game, 'micah')

    const micah = game.players.byName('micah')
    expect(micah.dreadnoughtsInConflict).toBe(0)
    expect(micah.dreadnoughtsInGarrison).toBe(1)
  })

  test('can force an enemy sandworm to retreat', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      dennis: { handExact: ['Desert Ambush'] },
      conflict: { deployedSandworms: { micah: 1 } },
    })
    game.run()

    t.choose(game, 'Agent Turn.Desert Ambush')
    t.choose(game, 'Imperial Basin')
    t.choose(game, 'Desert Ambush')
    t.choose(game, 'Deploy 1 troop(s) from garrison')
    t.choose(game, 'micah')

    expect(game.state.conflict.deployedSandworms.micah).toBe(0)

    const retreat = game.log.getLog().find(e => e.template === '{player} forces {player2} to retreat 1 {kind}')
    expect(retreat.args.player.value).toBe('dennis')
    expect(retreat.args.player2.value).toBe('micah')
    expect(retreat.args.kind.value).toBe('sandworm')
  })

  test('lets the attacker choose a sandworm when the enemy has mixed units', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      dennis: { handExact: ['Desert Ambush'] },
      micah: { dreadnoughtsInConflict: 1, dreadnoughtsInGarrison: 0, dreadnoughtsInSupply: 1 },
      conflict: {
        deployedTroops: { micah: 1 },
        deployedSandworms: { micah: 1 },
      },
    })
    game.run()

    t.choose(game, 'Agent Turn.Desert Ambush')
    t.choose(game, 'Imperial Basin')
    t.choose(game, 'Desert Ambush')
    t.choose(game, 'Deploy 1 troop(s) from garrison')
    t.choose(game, 'micah')
    t.choose(game, 'Retreat a sandworm')

    expect(game.state.conflict.deployedSandworms.micah).toBe(0)
    expect(game.state.conflict.deployedTroops.micah).toBe(1)
    expect(game.players.byName('micah').dreadnoughtsInConflict).toBe(1)
  })

  test('deploying only a dreadnought does not trigger retreats', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      dennis: {
        handExact: ['Desert Ambush'],
        troopsInGarrison: 0,
        dreadnoughtsInGarrison: 1,
        dreadnoughtsInSupply: 1,
      },
      conflict: { deployedTroops: { micah: 2 } },
    })
    game.run()

    t.choose(game, 'Agent Turn.Desert Ambush')
    t.choose(game, 'Imperial Basin')
    t.choose(game, 'Desert Ambush')
    t.choose(game, 'Deploy 1 dreadnought')

    expect(game.players.byName('dennis').dreadnoughtsInConflict).toBe(1)
    expect(game.state.conflict.deployedTroops.micah).toBe(2)
    expect(t.currentChoices(game)).not.toContain('micah')
  })
})
