const { BaseActionManager } = require('../lib/game/index.js')
const res = require('./res/index.js')


class AgricolaActionManager extends BaseActionManager {
  constructor(game) {
    super(game)
  }

  // ---------------------------------------------------------------------------
  // Stats tracking
  // ---------------------------------------------------------------------------

  _recordCardPlayed(player, card) {
    if (!this.game.stats) {
      return
    }

    const cardId = card.id
    const setId = card.definition?.deck || 'major'

    this.game.stats.cards.played[cardId] = {
      name: card.name,
      type: card.type,
      setId: setId,
      playedBy: player.name,
      roundPlayed: this.game.state.round,
    }

    if (this.game.stats.players[player.name]) {
      this.game.stats.players[player.name].played.push(cardId)
    }
  }

  // ---------------------------------------------------------------------------
  // Cost choice helpers
  // ---------------------------------------------------------------------------

  _formatCostLabel(cost) {
    const parts = Object.entries(cost).map(([resource, amount]) => `${amount} ${resource}`)
    return parts.join(', ') || 'free'
  }

  _applyBuildingResourceDiscount(player, cost, discount) {
    const buildingResources = ['wood', 'clay', 'stone', 'reed'].filter(r => (cost[r] || 0) > 0)
    if (buildingResources.length === 0 || discount <= 0) {
      return cost
    }

    const modified = { ...cost }
    if (buildingResources.length === 1) {
      modified[buildingResources[0]] = Math.max(0, modified[buildingResources[0]] - discount)
    }
    else {
      const choices = buildingResources.map(r => this.option({
        id: r,
        title: `Reduce ${r} by 1`,
        kind: 'resource',
      }))
      const selection = this.choose(player, choices, {
        title: 'Choose building resource discount',
        min: 1,
        max: 1,
      })
      const chosenResource = selection[0].id
      modified[chosenResource] = Math.max(0, modified[chosenResource] - discount)
    }
    return modified
  }

  _applyAnyResourceDiscount(player, cost, discount) {
    // A stable is an unused building piece, not a good a discount can replace.
    const resources = Object.keys(cost).filter(r => r !== 'stable' && (cost[r] || 0) > 0)
    if (resources.length === 0 || discount <= 0) {
      return cost
    }

    const modified = { ...cost }
    if (resources.length === 1) {
      modified[resources[0]] = Math.max(0, modified[resources[0]] - discount)
    }
    else {
      const choices = resources.map(r => this.option({
        id: r,
        title: `Reduce ${r} by 1`,
        kind: 'resource',
      }))
      const selection = this.choose(player, choices, {
        title: 'Choose resource discount',
        min: 1,
        max: 1,
      })
      const chosenResource = selection[0].id
      modified[chosenResource] = Math.max(0, modified[chosenResource] - discount)
    }
    return modified
  }

  _playMinorWithCostChoice(player, cardId) {
    const card = this.game.cards.byId(cardId)
    const affordableOptions = player.getAffordableCardCostOptions(cardId)

    let chosenCost
    if (affordableOptions.length > 1) {
      const costChoices = affordableOptions.map((opt, idx) => this.option({
        id: `cost-${idx}`,
        title: this._formatCostLabel(opt.cost),
      }))
      const selection = this.choose(player, costChoices, {
        title: `Choose payment for ${card.name}`,
        min: 1,
        max: 1,
      })
      const selectedIdx = Number(selection[0].id.slice('cost-'.length))
      chosenCost = affordableOptions[selectedIdx].cost
    }
    else {
      chosenCost = affordableOptions[0].cost
    }

    // Apply House Redevelopment discount (Hunting Trophy)
    if ((player._houseRedevelopmentDiscount || 0) > 0) {
      chosenCost = this._applyBuildingResourceDiscount(player, chosenCost, player._houseRedevelopmentDiscount)
    }
    if ((player._anyResourceDiscount || 0) > 0) {
      chosenCost = this._applyAnyResourceDiscount(player, chosenCost, player._anyResourceDiscount)
    }

    player.playCard(cardId)
    this._recordCardPlayed(player, card)

    this.log.add({
      template: '{player} plays {card}',
      args: { player, card: card },
    })
    player.payCardCost(cardId, chosenCost)

    if (card.hasHook('onPlay')) {
      this.log.indent()
      card.callHook('onPlay', this.game, player, chosenCost)
      this.log.outdent()
    }

    this.game.registerCardActionSpace(player, card)
    this.game.callPlayerCardHook(player, 'onBuildImprovement', chosenCost, card)
    this.callOnAnyBuildImprovementHooks(player, chosenCost, card)
    this.maybePassLeft(player, cardId)
  }

  // ---------------------------------------------------------------------------
  // Anytime actions support
  // ---------------------------------------------------------------------------

  choose(player, choicesOrFn, opts = {}) {
    while (true) {
      const choices = typeof choicesOrFn === 'function' ? choicesOrFn() : choicesOrFn
      const anytimeActions = this.game.getAnytimeActions(player)
      const hasAnytime = anytimeActions.length > 0

      const hasActiveAnytime = anytimeActions.some(a => !a.passive)
      const result = super.choose(player, choices, {
        ...opts,
        anytimeActions: hasAnytime ? anytimeActions : undefined,
        noAutoRespond: opts.noAutoRespond || hasActiveAnytime || undefined,
      })

      if (result && result.action === 'anytime-action') {
        this.game.executeAnytimeAction(player, result.anytimeAction)
        continue
      }

      return result
    }
  }

  // ---------------------------------------------------------------------------
  // Resource collection actions
  // ---------------------------------------------------------------------------

  takeAccumulatedResource(player, actionId) {
    const actionState = this.game.state.actionSpaces[actionId]
    if (!actionState || actionState.accumulated === 0) {
      return false
    }

    const action = res.getActionById(actionId)
    if (!action || !action.accumulates) {
      return false
    }

    // Give all accumulated resources
    for (const [resource] of Object.entries(action.accumulates)) {
      this.log.add({
        template: '{player} takes {amount} {resource}',
        args: { player, amount: actionState.accumulated, resource },
      })

      if (resource === 'sheep' || resource === 'boar' || resource === 'cattle') {
        // Animals need placement. Cards like Reclamation Plow / Special Food care
        // whether the taken animals *could* all fit (allowing rearrange / free
        // space), not whether canPlaceAnimals is true with the current layout.
        const count = actionState.accumulated
        const allAccommodated = player.canAccommodateAnimals(resource, count)

        // Cards such as Animal Dealer may buy an extra animal before these are
        // placed, so food from cooking the market animals cannot pay for it.
        // The extra animal is placed in the same batch.
        let extra = 0
        const bonusResults = this.game.callPlayerCardHook(
          player, 'onBeforePlaceAccumulatedAnimals', actionId, resource, count,
        )
        for (const { result } of bonusResults) {
          if (typeof result === 'number' && result > 0) {
            extra += result
          }
        }
        const placeCount = count + extra

        // PetGrower (and similar cards) require manual placement so the player
        // can choose to leave the house pet slot empty for their bonus
        const forceModal = this.game.getPlayerActiveCards(player)
          .some(c => c.definition.forceManualAnimalPlacement)

        if (forceModal) {
          this.handleAnimalPlacement(player, { [resource]: placeCount }, { forceModal: true })
        }
        else if (player.canPlaceAnimals(resource, placeCount)) {
          player.placeAnimals(resource, placeCount)
        }
        else {
          this.handleAnimalOverflow(player, resource, placeCount)
        }

        this.game.callPlayerCardHook(player, 'onTakeAnimals', resource, count, allAccommodated)
        if (resource === 'boar') {
          this.game.callPlayerCardHook(player, 'onGainBoar', count, true)
        }
      }
      else {
        player.addResource(resource, actionState.accumulated)
        if (resource === 'wood') {
          player._lastWoodTaken = actionState.accumulated
        }
        this.game.callPlayerCardHook(player, 'onObtainResource', resource, actionState.accumulated)
      }
    }

    actionState.accumulated = 0

    if (action.accumulates.wood) {
      this.game.callPlayerCardHook(player, 'onGainWood')
    }

    // Give bonus resources placed on this space by card effects (e.g. Outskirts Director)
    if (actionState.bonusResources) {
      for (const [resource, amount] of Object.entries(actionState.bonusResources)) {
        if (amount > 0) {
          player.addResource(resource, amount)
          this.log.add({
            template: '{player} takes {amount} bonus {resource}',
            args: { player, amount, resource },
          })
        }
      }
      actionState.bonusResources = null
    }

    // Some accumulating actions also give instant resources (e.g., Riverbank Forest)
    if (action.gives) {
      this.giveResources(player, action.gives)
    }

    return true
  }

  /**
   * Handle placement of animals when they don't all fit.
   * For version 4+: Uses new modal with full placement control.
   * For version 3 and earlier: Uses legacy per-animal-type Cook/Release choices.
   * @param {Object} player - The player receiving animals
   * @param {Object} animals - Map of animal type to count, e.g. { sheep: 3, boar: 1 }
   */
  handleAnimalPlacement(player, animals, options = {}) {
    // Version 4+: New unified modal flow
    // Try to place as many as possible first (unless forced to show modal)
    const overflow = {}
    if (options.forceModal) {
      Object.assign(overflow, animals)
    }
    else {
      for (const [animalType, count] of Object.entries(animals)) {
        let remaining = count
        while (remaining > 0 && player.canPlaceAnimals(animalType, 1)) {
          player.placeAnimals(animalType, 1)
          remaining--
        }
        if (remaining > 0) {
          overflow[animalType] = remaining
        }
      }

      // If everything fit, we're done
      if (Object.keys(overflow).length === 0) {
        return
      }
    }

    // There's overflow - show placement modal
    const locations = player.getAnimalPlacementLocationsWithAvailability()
    const cookingRates = this.getCookingRates(player)

    const choices = [this.option({ id: 'place-animals', title: 'Place Animals' })]
    if (player.hasCookingAbility()) {
      choices.push(this.option({ id: 'cook', title: 'Cook' }))
    }
    choices.push(this.option({ id: 'release', title: 'Release' }))

    const result = this.choose(player, choices, {
      type: 'animal-placement',
      incoming: overflow,
      locations,
      cookingRates,
      requiresEmptyPasture: player.mustKeepPastureEmpty(),
    })

    // Check response format - new modal returns object with action/placements
    if (result && result.action === 'animal-placement' && result.placements) {
      const applyResult = player.applyAnimalPlacements({
        placements: result.placements,
        overflow: result.overflow,
        incoming: overflow,
        removals: result.removals || [],
      })

      if (applyResult.success) {
        this.logAnimalPlacements(player, result, applyResult)
      }
      else {
        this.log.add({
          template: 'Error placing animals: {error}',
          args: { error: applyResult.error },
        })
      }
      return
    }

    // Fallback for simple Cook/Release response
    const selection = Array.isArray(result) ? result : [result]

    for (const [animalType, remaining] of Object.entries(overflow)) {
      this.log.add({
        template: '{player} cannot house {count} {animal}',
        args: { player, count: remaining, animal: animalType },
      })

      if (selection.includes('Cook') && player.hasCookingAbility()) {
        const food = player.cookAnimal(animalType, remaining)
        this.log.add({
          template: '{player} cooks {count} {animal} for {food} food',
          args: { player, count: remaining, animal: animalType, food },
        })
      }
      else {
        this.log.add({
          template: '{player} releases {count} {animal}',
          args: { player, count: remaining, animal: animalType },
        })
      }
    }
  }

  /**
   * Get cooking rates for the player's cooking improvement.
   * @param {Object} player
   * @returns {Object|null} { improvementName, rates: { sheep: n, boar: n, cattle: n } }
   */
  getCookingRates(player) {
    const imp = player.getCookingImprovement()
    if (!imp || !imp.cookingRates) {
      return null
    }
    return {
      improvementName: imp.name,
      rates: imp.cookingRates,
    }
  }

  /**
   * Log the results of animal placement.
   */
  logAnimalPlacements(player, result, applyResult) {
    // Log placements by location
    const placementsByLoc = {}
    for (const p of result.placements) {
      if (p.count > 0) {
        if (!placementsByLoc[p.locationId]) {
          placementsByLoc[p.locationId] = []
        }
        placementsByLoc[p.locationId].push(`${p.count} ${p.animalType}`)
      }
    }

    for (const [locId, placed] of Object.entries(placementsByLoc)) {
      this.log.add({
        template: '{player} places {animals} at {location}',
        args: { player, animals: placed.join(', '), location: locId },
      })
    }

    // Log cooking
    if (result.overflow?.cook) {
      for (const [animalType, count] of Object.entries(result.overflow.cook)) {
        if (count > 0) {
          this.log.add({
            template: '{player} cooks {count} {animal}',
            args: { player, count, animal: animalType },
          })
        }
      }
    }
    if (applyResult.cooked) {
      this.log.add({
        template: '{player} gains {food} food from cooking',
        args: { player, food: applyResult.cooked.food },
      })
    }

    // Log releases
    if (result.overflow?.release) {
      for (const [animalType, count] of Object.entries(result.overflow.release)) {
        if (count > 0) {
          this.log.add({
            template: '{player} releases {count} {animal}',
            args: { player, count, animal: animalType },
          })
        }
      }
    }
  }

  /**
   * Handle breeding placement when babies don't all fit automatically.
   * Shows the animal placement modal with breeding constraints.
   * @param {Object} player - The player breeding animals
   * @param {Object} pendingBabies - { sheep: 1, boar: 1, cattle: 1 } babies to place
   * @returns {Object} The bred result { sheep: n, boar: n, cattle: n }
   */
  handleBreedingPlacement(player, pendingBabies) {
    // Compute breeding requirements for each type
    const breedingRequirements = {}
    for (const type of res.animalTypes) {
      if (pendingBabies[type]) {
        breedingRequirements[type] = player._getBreedingRequirement(type)
      }
    }

    const locations = player.getAnimalPlacementLocationsWithAvailability()
    const cookingRates = this.getCookingRates(player)

    const choices = [this.option({ id: 'place-animals', title: 'Place Animals' })]
    if (player.hasCookingAbility()) {
      choices.push(this.option({ id: 'cook', title: 'Cook' }))
    }
    choices.push(this.option({ id: 'release', title: 'Release' }))

    const result = this.choose(player, choices, {
      type: 'animal-placement',
      breeding: true,
      incoming: pendingBabies,
      breedingRequirements,
      locations,
      cookingRates,
      requiresEmptyPasture: player.mustKeepPastureEmpty(),
    })

    // New modal response
    if (result && result.action === 'animal-placement' && result.placements) {
      // Compute accepted babies from the final animal totals.
      // A baby is accepted if the final state has enough animals (parents + baby).
      const acceptedBabies = {}
      const deltPlaced = {}
      const deltRemoved = {}
      for (const type of res.animalTypes) {
        deltPlaced[type] = 0
        deltRemoved[type] = 0
      }
      for (const p of (result.placements || [])) {
        deltPlaced[p.animalType] = (deltPlaced[p.animalType] || 0) + p.count
      }
      for (const r of (result.removals || [])) {
        deltRemoved[r.animalType] = (deltRemoved[r.animalType] || 0) + r.count
      }
      // A baby is "accepted" (born) if the final parent count meets the threshold.
      // Use currentTotal - deltRemoved + deltPlaced to get the final animal count,
      // then subtract the baby if it was placed (not released). This handles both
      // move flows (remove+replace) and non-move flows (parents stay in place).
      for (const type of res.animalTypes) {
        const baby = pendingBabies[type] || 0
        if (baby === 0) {
          acceptedBabies[type] = 0
          continue
        }
        const currentTotal = player.getTotalAnimals(type)
        const babyOverflow = (result.overflow?.cook?.[type] || 0) + (result.overflow?.release?.[type] || 0)
        const babyPlaced = Math.max(0, baby - babyOverflow)
        const finalParentCount = Math.max(0, currentTotal - deltRemoved[type] + deltPlaced[type] - babyPlaced)
        const required = breedingRequirements[type] || 2
        acceptedBabies[type] = finalParentCount >= required ? baby : 0
      }

      const applyResult = player.applyAnimalPlacements({
        placements: result.placements,
        overflow: result.overflow,
        incoming: pendingBabies,
        removals: result.removals || [],
        breedingConstraints: {
          requirements: breedingRequirements,
          acceptedBabies,
        },
      })

      if (applyResult.success) {
        this.logAnimalPlacements(player, result, applyResult)
        return acceptedBabies
      }
      else {
        this.log.add({
          template: 'Error placing animals: {error}',
          args: { error: applyResult.error },
        })
        // Fall through to auto-breed fallback
      }
    }

    // Fallback: auto-breed what fits (current behavior for old clients / simple response)
    const bred = { sheep: 0, boar: 0, cattle: 0 }
    for (const [type, count] of Object.entries(pendingBabies)) {
      if (player.canPlaceAnimals(type, count)) {
        player.placeAnimals(type, count)
        bred[type] = count
      }
    }
    return bred
  }

  promptAnimalReorganization(player) {
    const total = player.getTotalAnimals('sheep') + player.getTotalAnimals('boar') + player.getTotalAnimals('cattle')
    if (total === 0) {
      return
    }
    this.handleAnimalPlacement(player, {}, { forceModal: true })
  }

  // Herbal Garden: if every pasture has animals, the player must empty one.
  enforceEmptyPasture(player) {
    let attempts = 0
    while (player.violatesEmptyPastureRule() && attempts < 8) {
      attempts++
      this.handleAnimalPlacement(player, {}, { forceModal: true })
    }
  }

  // Entry point for animal overflow - redirects to unified handler
  handleAnimalOverflow(player, animalType, count) {
    this.handleAnimalPlacement(player, { [animalType]: count })
  }

  giveResources(player, resources) {
    for (const [resource, amount] of Object.entries(resources)) {
      player.addResource(resource, amount)
      this.log.add({
        template: '{player} receives {amount} {resource}',
        args: { player, amount, resource },
      })
      this.game.callPlayerCardHook(player, 'onObtainResource', resource, amount)
    }

    if (resources.grain) {
      this.game.callPlayerCardHook(player, 'onGainGrain', resources.grain)
    }
  }

  // Handle action that lets player choose from resource options
  chooseResources(player, action) {
    const options = action.allowsResourceChoice
    const count = action.choiceCount || 1
    const mustBeDifferent = action.choiceMustBeDifferent || false
    const buildResourceChoices = (resources) => resources.map(r => this.option({
      id: r, title: r, kind: 'resource',
    }))

    if (count === 1) {
      // Single choice
      const selection = this.choose(player, buildResourceChoices(options), {
        title: 'Choose a resource',
        min: 1,
        max: 1,
      })

      const chosen = selection[0].id
      player.addResource(chosen, 1)
      this.log.add({
        template: '{player} takes 1 {resource}',
        args: { player, resource: chosen },
      })
    }
    else if (count === 2 && mustBeDifferent) {
      // Two different choices (Resource Market)
      const firstSelection = this.choose(player, buildResourceChoices(options), {
        title: 'Choose first resource',
        min: 1,
        max: 1,
      })

      const firstResource = firstSelection[0].id
      player.addResource(firstResource, 1)

      const remainingOptions = options.filter(r => r !== firstResource)
      const secondSelection = this.choose(player, buildResourceChoices(remainingOptions), {
        title: 'Choose second resource (must be different)',
        min: 1,
        max: 1,
      })

      const secondResource = secondSelection[0].id
      player.addResource(secondResource, 1)

      this.log.add({
        template: '{player} takes 1 {first} and 1 {second}',
        args: { player, first: firstResource, second: secondResource },
      })
    }
    else {
      // Multiple same choices allowed
      for (let i = 0; i < count; i++) {
        const selection = this.choose(player, buildResourceChoices(options), {
          title: `Choose resource ${i + 1} of ${count}`,
          min: 1,
          max: 1,
        })

        const chosen = selection[0].id
        player.addResource(chosen, 1)
        this.log.add({
          template: '{player} takes 1 {resource}',
          args: { player, resource: chosen },
        })
      }
    }

    return true
  }


}

module.exports = { AgricolaActionManager }

require('./actions/building')
require('./actions/farming')
require('./actions/fencing')
require('./actions/familyGrowth')
require('./actions/cards')
require('./actions/startingPlayer')
require('./actions/execute')
require('./actions/hooks')
