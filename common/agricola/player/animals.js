const { AgricolaPlayer } = require('../AgricolaPlayer.js')
const res = require('../res/index.js')


AgricolaPlayer.prototype.getTotalAnimals = function(type) {
  let count = 0

  // Count house animals
  count += this.housePets[type] || 0

  // Count in pastures
  for (const pasture of this.farmyard.pastures) {
    if (pasture.animalType === type) {
      count += pasture.animalCount
    }
  }

  // Count in unfenced stables
  for (const stable of this.getStableSpaces()) {
    const pasture = this.getPastureAtSpace(stable.row, stable.col)
    if (!pasture && stable.animal === type) {
      count += stable.animalCount || 1
    }
  }

  // Count on card-based holders
  for (const holding of this.getAnimalHoldingCards()) {
    count += holding.animals[type] || 0
  }

  return count
}

AgricolaPlayer.prototype.getAllAnimals = function() {
  return {
    sheep: this.getTotalAnimals('sheep'),
    boar: this.getTotalAnimals('boar'),
    cattle: this.getTotalAnimals('cattle'),
  }
}

AgricolaPlayer.prototype.getAnimalsInHouse = function() {
  return (this.housePets.sheep || 0) + (this.housePets.boar || 0) + (this.housePets.cattle || 0)
}

AgricolaPlayer.prototype.hasAllAnimalTypes = function() {
  return this.getTotalAnimals('sheep') > 0
    && this.getTotalAnimals('boar') > 0
    && this.getTotalAnimals('cattle') > 0
}

AgricolaPlayer.prototype.getCategoriesWithMaxScore = function() {
  // Compute category scores directly to avoid infinite recursion when called
  // from getEndGamePoints (which is called from getBonusPoints -> getScoreState -> getScoreBreakdown).
  let count = 0

  let fields = this.getFieldCount()
  for (const cardId of this.playedMinorImprovements) {
    const card = this.cards.byId(cardId)
    if (card && card.definition.wildcardRoles
        && card.definition.wildcardRoles.includes('field')) {
      fields++
    }
  }

  const categoryValues = {
    fields,
    pastures: this.getPastureCount(),
    grain: this.getTotalGrain(),
    vegetables: this.getTotalVegetables(),
    sheep: this.getTotalAnimals('sheep'),
    boar: this.getTotalAnimals('boar'),
    cattle: this.getTotalAnimals('cattle'),
  }

  for (const [cat, value] of Object.entries(categoryValues)) {
    if (res.scoreCategory(cat, value) >= 4) {
      count++
    }
  }

  // Fenced stables: max is 4+ stables
  if (this.getFencedStableCount() >= 4) {
    count++
  }
  return count
}

// Get total count of building resources (for tie-breaker)
// Revised Edition: wood + clay + reed + stone remaining in supply
AgricolaPlayer.prototype.getBuildingResourcesCount = function() {
  return this.wood + this.clay + this.reed + this.stone
}

AgricolaPlayer.prototype.getPastureAtSpace = function(row, col) {
  for (const pasture of this.farmyard.pastures) {
    if (pasture.spaces.some(s => s.row === row && s.col === col)) {
      return pasture
    }
  }
  return null
}

AgricolaPlayer.prototype.isRoomAdjacentToField = function(room) {
  const neighbors = this.getOrthogonalNeighbors(room.row, room.col)
  return neighbors.some(n => {
    const space = this.getSpace(n.row, n.col)
    return space && space.type === 'field'
  })
}

AgricolaPlayer.prototype.isRoomAdjacentToPasture = function(room) {
  const neighbors = this.getOrthogonalNeighbors(room.row, room.col)
  return neighbors.some(n => this.getPastureAtSpace(n.row, n.col) !== null)
}

AgricolaPlayer.prototype.getPastureCapacity = function(pasture) {
  // 2 animals per space
  let capacity = pasture.spaces.length * 2

  // Check for stables in pasture (doubles capacity)
  let hasStable = false
  for (const coord of pasture.spaces) {
    const space = this.getSpace(coord.row, coord.col)
    if (space && space.hasStable) {
      hasStable = true
      break
    }
  }

  if (hasStable) {
    capacity *= 2
  }

  // Apply card modifiers (Drinking Trough: +2 per pasture)
  capacity = this.applyPastureCapacityModifiers(pasture, capacity)

  if (hasStable) {
    for (const card of this.getActiveCards()) {
      if (card.hasHook('modifyStableCapacity')) {
        capacity = card.callHook('modifyStableCapacity', this.game, this, capacity, true)
      }
    }
  }

  return capacity
}

/**
 * Number of pastures that are at capacity (holding the maximum number of animals).
 * Used by Full Farmer occupation for getEndGamePoints.
 */
AgricolaPlayer.prototype.getFullPastureCount = function() {
  let count = 0
  for (const pasture of this.farmyard.pastures) {
    const capacity = this.getPastureCapacity(pasture)
    const animals = pasture.animalCount || 0
    if (animals >= capacity && capacity > 0) {
      count++
    }
  }
  return count
}

AgricolaPlayer.prototype.getModifiedUnfencedStableCapacity = function(stable) {
  let capacity = 1
  for (const card of this.getActiveCards()) {
    if (card.hasHook('modifyStableCapacity')) {
      capacity = card.callHook('modifyStableCapacity', this.game, this, capacity, false, stable)
    }
  }
  return capacity
}

AgricolaPlayer.prototype.getUnfencedStableCapacity = function() {
  let capacity = 0
  for (const stable of this.getStableSpaces()) {
    if (!this.getPastureAtSpace(stable.row, stable.col)) {
      capacity += this.getModifiedUnfencedStableCapacity(stable)
    }
  }
  return capacity
}

AgricolaPlayer.prototype.hasEmptyUnfencedStable = function() {
  for (const stable of this.getStableSpaces()) {
    if (!this.getPastureAtSpace(stable.row, stable.col)) {
      const space = this.getSpace(stable.row, stable.col)
      if (!space.animal) {
        return true
      }
    }
  }
  return false
}

AgricolaPlayer.prototype.getTotalAnimalCapacity = function(animalType) {
  // House animals - capacity minus animals of other types
  let capacity = 0
  const houseCapacity = this.applyHouseAnimalCapacityModifiers(1)
  const totalInHouse = this.getAnimalsInHouse()
  const otherTypesInHouse = totalInHouse - (this.housePets[animalType] || 0)
  capacity += Math.max(0, houseCapacity - otherTypesInHouse)

  // Pastures that are empty or already have this type
  for (const pasture of this.farmyard.pastures) {
    if (!pasture.animalType || pasture.animalType === animalType) {
      capacity += this.getPastureCapacity(pasture)
    }
  }

  // Herbal Garden: one pasture must stay empty, so that space is not capacity.
  if (this.mustKeepPastureEmpty() && this.farmyard.pastures.length > 0) {
    capacity -= this._reservedEmptyPastureCapacity(animalType)
  }

  // Unfenced stables - only count if empty or same type
  for (const stable of this.getStableSpaces()) {
    if (!this.getPastureAtSpace(stable.row, stable.col)) {
      const space = this.getSpace(stable.row, stable.col)
      if (!space.animal || space.animal === animalType) {
        capacity += this.getModifiedUnfencedStableCapacity(stable)
      }
    }
  }

  // Card-based holders. Like pastures, these contribute their FULL capacity
  // for compatible types — current occupants are already counted by
  // getTotalAnimals, so totals balance for canPlaceAnimals / overflow checks.
  for (const holding of this.getAnimalHoldingCards()) {
    // Skip if this card doesn't allow this animal type
    if (holding.allowedTypes && !holding.allowedTypes.includes(animalType)) {
      continue
    }

    if (holding.perTypeLimits) {
      capacity += holding.perTypeLimits[animalType] || 0
    }
    else if (holding.sameTypeOnly) {
      // Same-type-only: skip if card already has a different type
      const existingType = Object.entries(holding.animals).find(([, n]) => n > 0)?.[0]
      if (existingType && existingType !== animalType) {
        continue
      }
      capacity += holding.capacity
    }
    else if (holding.mixedTypes) {
      // Mixed types: full capacity minus slots taken by other types
      const otherCount = Object.entries(holding.animals)
        .filter(([t]) => t !== animalType)
        .reduce((sum, [, n]) => sum + n, 0)
      capacity += Math.max(0, holding.capacity - otherCount)
    }
    else {
      capacity += holding.capacity
    }
  }

  return capacity
}

/**
 * Get all locations where animals can be placed, with capacity info.
 * Used by the animal placement modal.
 * @returns {Array} Array of location objects with placement info
 */
AgricolaPlayer.prototype.getAnimalPlacementLocations = function() {
  const locations = []

  // House (animal slots)
  const houseCapacity = this.applyHouseAnimalCapacityModifiers(1)
  const houseLoc = {
    id: 'house',
    type: 'house',
    name: 'House',
    currentCount: this.getAnimalsInHouse(),
    maxCapacity: houseCapacity,
    currentAnimals: { ...this.housePets },
  }
  if (houseCapacity > 1) {
    houseLoc.mixedTypes = true
  }
  else {
    // Single capacity: behave like single-type slot
    const existingType = Object.entries(this.housePets).find(([, n]) => n > 0)?.[0] || null
    houseLoc.currentAnimalType = existingType
  }
  locations.push(houseLoc)

  // Pastures
  for (const pasture of this.farmyard.pastures) {
    const hasStable = pasture.spaces.some(s => {
      const space = this.getSpace(s.row, s.col)
      return space && space.hasStable
    })

    locations.push({
      id: `pasture-${pasture.id}`,
      type: 'pasture',
      name: `Pasture (${pasture.spaces.length} space${pasture.spaces.length > 1 ? 's' : ''})`,
      spaces: pasture.spaces,
      hasStable,
      currentAnimalType: pasture.animalType,
      currentCount: pasture.animalCount,
      maxCapacity: this.getPastureCapacity(pasture),
    })
  }

  // Unfenced stables
  for (const stable of this.getStableSpaces()) {
    if (!this.getPastureAtSpace(stable.row, stable.col)) {
      const space = this.getSpace(stable.row, stable.col)
      locations.push({
        id: `stable-${stable.row}-${stable.col}`,
        type: 'unfenced-stable',
        name: 'Unfenced Stable',
        space: { row: stable.row, col: stable.col },
        currentAnimalType: space.animal || null,
        currentCount: space.animalCount || (space.animal ? 1 : 0),
        maxCapacity: this.getModifiedUnfencedStableCapacity(stable),
      })
    }
  }

  // Card-based animal holders
  for (const holding of this.getAnimalHoldingCards()) {
    const loc = {
      id: `card-${holding.cardId}`,
      type: 'card',
      name: holding.name,
      cardId: holding.cardId,
      mixedTypes: holding.mixedTypes,
      sameTypeOnly: holding.sameTypeOnly,
      allowedTypes: holding.allowedTypes,
      perTypeLimits: holding.perTypeLimits,
      currentAnimals: { ...holding.animals },
      currentCount: this.getCardAnimalTotal(holding.cardId),
      maxCapacity: holding.capacity,
    }
    // For sameTypeOnly cards, derive currentAnimalType
    if (holding.sameTypeOnly) {
      loc.currentAnimalType = Object.entries(holding.animals).find(([, n]) => n > 0)?.[0] || null
    }
    locations.push(loc)
  }

  return locations
}

/**
 * Calculate available capacity at each location for each animal type.
 * A location can only hold one type - if it has animals, only that type can be added.
 * @returns {Array} Locations with availableFor map added
 */
AgricolaPlayer.prototype.getAnimalPlacementLocationsWithAvailability = function() {
  const locations = this.getAnimalPlacementLocations()

  for (const loc of locations) {
    const available = loc.maxCapacity - loc.currentCount
    loc.availableFor = {}

    if (loc.perTypeLimits) {
      // Per-type limits: each type has its own capacity
      for (const animalType of res.animalTypes) {
        const limit = loc.perTypeLimits[animalType] || 0
        const current = loc.currentAnimals?.[animalType] || 0
        loc.availableFor[animalType] = Math.max(0, limit - current)
      }
    }
    else if (loc.sameTypeOnly) {
      // Same-type-only: if has a current type, only that type; if empty, all allowed
      const currentType = loc.currentAnimalType
      for (const animalType of res.animalTypes) {
        if (loc.allowedTypes && !loc.allowedTypes.includes(animalType)) {
          loc.availableFor[animalType] = 0
        }
        else if (currentType && currentType !== animalType) {
          loc.availableFor[animalType] = 0
        }
        else {
          loc.availableFor[animalType] = available
        }
      }
    }
    else if (loc.mixedTypes) {
      // Mixed-type holders share a capacity pool across all types
      for (const animalType of res.animalTypes) {
        if (loc.allowedTypes && !loc.allowedTypes.includes(animalType)) {
          loc.availableFor[animalType] = 0
        }
        else {
          loc.availableFor[animalType] = available
        }
      }
    }
    else {
      for (const animalType of res.animalTypes) {
        if (loc.allowedTypes && !loc.allowedTypes.includes(animalType)) {
          loc.availableFor[animalType] = 0
        }
        else if (loc.currentAnimalType === null || loc.currentAnimalType === undefined) {
          // Empty location - can place any allowed type
          loc.availableFor[animalType] = available
        }
        else if (loc.currentAnimalType === animalType) {
          // Same type - can add more
          loc.availableFor[animalType] = available
        }
        else {
          // Different type - can't mix
          loc.availableFor[animalType] = 0
        }
      }
    }
  }

  // The last empty pasture cannot take animals while Herbal Garden is in play.
  if (this.mustKeepPastureEmpty()) {
    const emptyPastures = locations.filter(loc => loc.type === 'pasture' && !(loc.currentCount > 0))
    if (emptyPastures.length === 1) {
      for (const animalType of res.animalTypes) {
        emptyPastures[0].availableFor[animalType] = 0
      }
    }
  }

  return locations
}

AgricolaPlayer.prototype.mustKeepPastureEmpty = function() {
  return this.getActiveCards().some(card => card.definition.requiresEmptyPasture)
}

AgricolaPlayer.prototype.violatesEmptyPastureRule = function() {
  if (!this.mustKeepPastureEmpty() || this.farmyard.pastures.length === 0) {
    return false
  }
  return this.farmyard.pastures.every(pasture => pasture.animalCount > 0)
}

// Capacity of the pasture that must stay empty. When one is already empty,
// that is the smallest empty pasture. When none is empty, no pasture that
// could hold this type counts until the player empties one.
AgricolaPlayer.prototype._reservedEmptyPastureCapacity = function(animalType) {
  const empty = this.farmyard.pastures.filter(pasture => !(pasture.animalCount > 0))
  if (empty.length > 0) {
    return Math.min(...empty.map(pasture => this.getPastureCapacity(pasture)))
  }

  let blocked = 0
  for (const pasture of this.farmyard.pastures) {
    if (!pasture.animalType || pasture.animalType === animalType) {
      blocked += this.getPastureCapacity(pasture)
    }
  }
  return blocked
}

AgricolaPlayer.prototype.canPlaceAnimals = function(animalType, count) {
  const currentCount = this.getTotalAnimals(animalType)
  const capacity = this.getTotalAnimalCapacity(animalType)
  return currentCount + count <= capacity
}

/**
 * Capacity for an animal type if the farm can be freely rearranged
 * (clear/retype pastures, pet, stables, and eligible card holders).
 * Used by cards that care whether taken animals *could* be accommodated.
 */
AgricolaPlayer.prototype.getRearrangeableAnimalCapacity = function(animalType) {
  let capacity = this.applyHouseAnimalCapacityModifiers(1)

  for (const pasture of this.farmyard.pastures) {
    capacity += this.getPastureCapacity(pasture)
  }

  if (this.mustKeepPastureEmpty() && this.farmyard.pastures.length > 0) {
    const smallest = Math.min(...this.farmyard.pastures.map(pasture => this.getPastureCapacity(pasture)))
    capacity -= smallest
  }

  const perStable = this.getModifiedUnfencedStableCapacity()
  for (const stable of this.getStableSpaces()) {
    if (!this.getPastureAtSpace(stable.row, stable.col)) {
      capacity += perStable
    }
  }

  for (const holding of this.getAnimalHoldingCards()) {
    if (holding.allowedTypes && !holding.allowedTypes.includes(animalType)) {
      continue
    }

    if (holding.perTypeLimits) {
      capacity += holding.perTypeLimits[animalType] || 0
    }
    else {
      capacity += holding.capacity || 0
    }
  }

  return capacity
}

/**
 * True if the farm has enough capacity to house `count` animals of this type
 * when existing animals may be rearranged or freed (cooked/released).
 */
AgricolaPlayer.prototype.canAccommodateAnimals = function(animalType, count) {
  return this.getRearrangeableAnimalCapacity(animalType) >= count
}

/**
 * True when every animal in `additional` can stay on the farm together with
 * the animals already there. Animals may move between pastures, the house,
 * unfenced stables, and cards. Cooking or releasing does not count as room.
 * A shared spot (one pasture, the pet, one stable) counts once, not once per type.
 */
AgricolaPlayer.prototype.canHouseAnimals = function(additional = {}) {
  return planAnimalHousing(this, additional) !== null
}

/**
 * Put `additional` animals on the farm, moving animals already there when
 * that is what makes room. Returns false without changing the farm when
 * they cannot all be kept.
 */
AgricolaPlayer.prototype.placeHousedAnimals = function(additional = {}) {
  const target = housedAnimalTarget(this, additional)
  const snapshot = this._snapshotAnimalState()

  if (tryPlaceAdditional(this, additional)) {
    return true
  }
  this._restoreAnimalState(snapshot)

  this._consolidateAnimals()
  if (tryPlaceAdditional(this, additional)) {
    return true
  }
  this._restoreAnimalState(snapshot)

  const plan = planAnimalHousing(this, additional)
  if (!plan) {
    return false
  }

  clearAnimalLocations(this)
  for (const step of plan) {
    putAnimalsAtLocation(this, step.loc, step.counts)
  }

  for (const type of res.animalTypes) {
    if (this.getTotalAnimals(type) !== target[type]) {
      this._restoreAnimalState(snapshot)
      return false
    }
  }
  return true
}

AgricolaPlayer.prototype.placeAnimals = function(animalType, count) {
  // Try to place animals automatically
  let remaining = count

  // First try pastures that already have this type
  for (const pasture of this.farmyard.pastures) {
    if (remaining <= 0) {
      break
    }
    if (pasture.animalType === animalType) {
      const capacity = this.getPastureCapacity(pasture)
      const canAdd = capacity - pasture.animalCount
      const toAdd = Math.min(remaining, canAdd)
      pasture.animalCount += toAdd
      remaining -= toAdd
    }
  }

  // Then try empty pastures. Herbal Garden fills the largest ones and leaves
  // the smallest empty. Without that card, keep the farm's pasture order.
  let emptyPastures = this.farmyard.pastures.filter(pasture => !(pasture.animalCount > 0))
  let usableEmpty = emptyPastures
  if (this.mustKeepPastureEmpty()) {
    emptyPastures = [...emptyPastures].sort(
      (a, b) => this.getPastureCapacity(b) - this.getPastureCapacity(a)
    )
    usableEmpty = emptyPastures.slice(0, Math.max(0, emptyPastures.length - 1))
  }
  for (const pasture of usableEmpty) {
    if (remaining <= 0) {
      break
    }
    pasture.animalType = animalType
    const capacity = this.getPastureCapacity(pasture)
    const toAdd = Math.min(remaining, capacity)
    pasture.animalCount = toAdd
    remaining -= toAdd
  }

  // Then try unfenced stables
  for (const stable of this.getStableSpaces()) {
    if (remaining <= 0) {
      break
    }
    if (!this.getPastureAtSpace(stable.row, stable.col)) {
      const space = this.getSpace(stable.row, stable.col)
      const currentCount = space.animalCount || (space.animal ? 1 : 0)
      const canAdd = this.getModifiedUnfencedStableCapacity(stable) - currentCount
      if (canAdd > 0 && (!space.animal || space.animal === animalType)) {
        const toAdd = Math.min(remaining, canAdd)
        space.animal = animalType
        space.animalCount = currentCount + toAdd
        remaining -= toAdd
      }
    }
  }

  // Finally try house
  if (remaining > 0) {
    const houseCapacity = this.applyHouseAnimalCapacityModifiers(1)
    const totalInHouse = this.getAnimalsInHouse()
    const canAddToHouse = Math.min(remaining, houseCapacity - totalInHouse)
    if (canAddToHouse > 0) {
      this.housePets[animalType] += canAddToHouse
      remaining -= canAddToHouse
    }
  }

  // Then try card-based holders
  for (const holding of this.getAnimalHoldingCards()) {
    if (remaining <= 0) {
      break
    }
    // Skip if this card doesn't allow this animal type
    if (holding.allowedTypes && !holding.allowedTypes.includes(animalType)) {
      continue
    }
    // Skip same-type-only cards with a different type present
    if (holding.sameTypeOnly) {
      const existingType = Object.entries(holding.animals).find(([, n]) => n > 0)?.[0]
      if (existingType && existingType !== animalType) {
        continue
      }
    }

    let canAdd
    if (holding.perTypeLimits) {
      const limit = holding.perTypeLimits[animalType] || 0
      const current = holding.animals[animalType] || 0
      canAdd = limit - current
    }
    else {
      const totalOnCard = Object.values(holding.animals).reduce((s, n) => s + n, 0)
      canAdd = holding.capacity - totalOnCard
    }

    const toAdd = Math.min(remaining, Math.max(0, canAdd))
    if (toAdd > 0) {
      this.addCardAnimal(holding.cardId, animalType, toAdd)
      remaining -= toAdd
    }
  }

  return remaining === 0
}

AgricolaPlayer.prototype.removeAnimals = function(animalType, count) {
  let remaining = count

  // Remove from pastures first
  for (const pasture of this.farmyard.pastures) {
    if (remaining <= 0) {
      break
    }
    if (pasture.animalType === animalType) {
      const toRemove = Math.min(remaining, pasture.animalCount)
      pasture.animalCount -= toRemove
      remaining -= toRemove
      if (pasture.animalCount === 0) {
        pasture.animalType = null
      }
    }
  }

  // Remove from unfenced stables
  for (const stable of this.getStableSpaces()) {
    if (remaining <= 0) {
      break
    }
    if (!this.getPastureAtSpace(stable.row, stable.col)) {
      const space = this.getSpace(stable.row, stable.col)
      if (space.animal === animalType) {
        const onSpace = space.animalCount || 1
        const toRemove = Math.min(remaining, onSpace)
        space.animalCount = onSpace - toRemove
        remaining -= toRemove
        if (space.animalCount === 0) {
          space.animal = null
        }
      }
    }
  }

  // Remove from card-based holders
  for (const holding of this.getAnimalHoldingCards()) {
    if (remaining <= 0) {
      break
    }
    const onCard = holding.animals[animalType] || 0
    const toRemove = Math.min(remaining, onCard)
    if (toRemove > 0) {
      this.removeCardAnimal(holding.cardId, animalType, toRemove)
      remaining -= toRemove
    }
  }

  // Remove from house
  if (remaining > 0 && this.housePets[animalType] > 0) {
    const toRemove = Math.min(remaining, this.housePets[animalType])
    this.housePets[animalType] -= toRemove
    remaining -= toRemove
  }

  return remaining === 0
}

// ---------------------------------------------------------------------------
// Card-based animal holding
// ---------------------------------------------------------------------------

AgricolaPlayer.prototype.getCardAnimals = function(cardId) {
  return this.cardAnimals[cardId] || { sheep: 0, boar: 0, cattle: 0 }
}

AgricolaPlayer.prototype.getCardAnimalTotal = function(cardId) {
  const animals = this.getCardAnimals(cardId)
  return animals.sheep + animals.boar + animals.cattle
}

AgricolaPlayer.prototype.addCardAnimal = function(cardId, type, count = 1) {
  if (!this.cardAnimals[cardId]) {
    this.cardAnimals[cardId] = { sheep: 0, boar: 0, cattle: 0 }
  }
  this.cardAnimals[cardId][type] += count
}

AgricolaPlayer.prototype.removeCardAnimal = function(cardId, type, count = 1) {
  if (!this.cardAnimals[cardId]) {
    return
  }
  this.cardAnimals[cardId][type] = Math.max(0, this.cardAnimals[cardId][type] - count)
}

AgricolaPlayer.prototype.getAnimalHoldingCards = function() {
  const holdings = []
  const cards = this.getActiveCards()
  for (const card of cards) {
    const def = card.definition

    // holdsAnimalsPerPasture: capacity = number of pastures, always mixed
    if (def.holdsAnimalsPerPasture) {
      holdings.push({
        card,
        cardId: card.id,
        name: card.name,
        capacity: this.getPastureCount(),
        mixedTypes: true,
        sameTypeOnly: false,
        allowedTypes: null,
        perTypeLimits: null,
        animals: { ...this.getCardAnimals(card.id) },
      })
      continue
    }

    // holdsCattlePerPasture: capacity = number of pastures, cattle only
    if (def.holdsCattlePerPasture) {
      holdings.push({
        card,
        cardId: card.id,
        name: card.name,
        capacity: this.getPastureCount(),
        mixedTypes: false,
        sameTypeOnly: false,
        allowedTypes: ['cattle'],
        perTypeLimits: null,
        animals: { ...this.getCardAnimals(card.id) },
      })
      continue
    }

    const holdsAnimals = def.holdsAnimals
    if (holdsAnimals === undefined || holdsAnimals === null) {
      continue
    }

    let capacity = 0
    let mixedTypes = !!def.mixedAnimals
    let sameTypeOnly = !!def.sameTypeOnly
    let allowedTypes = null
    let perTypeLimits = null

    if (typeof holdsAnimals === 'number') {
      // Static capacity (e.g., Stockyard: 3)
      capacity = holdsAnimals
    }
    else if (typeof holdsAnimals === 'boolean') {
      // Dynamic capacity via getAnimalCapacity (e.g., Petting Zoo)
      capacity = def.getAnimalCapacity(this.game, this)
    }
    else if (typeof holdsAnimals === 'object') {
      const entries = Object.entries(holdsAnimals)
      const hasBooleanValues = entries.some(([, v]) => v === true)

      if (hasBooleanValues) {
        // Dynamic capacity via getAnimalCapacity
        capacity = def.getAnimalCapacity(this.game, this)
        const hasAnyKey = entries.some(([k]) => k === 'any')
        if (!hasAnyKey) {
          // Type-restricted (e.g., { sheep: true })
          allowedTypes = entries.map(([k]) => k)
        }
      }
      else {
        // All values are numbers — per-type static limits (e.g., { sheep: 1, boar: 1, cattle: 1 })
        perTypeLimits = { ...holdsAnimals }
        capacity = Object.values(holdsAnimals).reduce((sum, n) => sum + n, 0)
        allowedTypes = Object.keys(holdsAnimals)
        if (allowedTypes.length > 1) {
          mixedTypes = true
        }
      }
    }

    holdings.push({
      card,
      cardId: card.id,
      name: card.name,
      capacity,
      mixedTypes,
      sameTypeOnly,
      allowedTypes,
      perTypeLimits,
      animals: { ...this.getCardAnimals(card.id) },
    })
  }
  return holdings
}

AgricolaPlayer.prototype._emptyPasturePlacementError = function(placements, removals) {
  if (!this.mustKeepPastureEmpty() || this.farmyard.pastures.length === 0) {
    return null
  }

  const counts = new Map()
  for (const pasture of this.farmyard.pastures) {
    counts.set(pasture.id, pasture.animalCount || 0)
  }
  for (const removal of removals || []) {
    if (!removal.locationId || !removal.locationId.startsWith('pasture-')) {
      continue
    }
    const id = parseInt(removal.locationId.slice('pasture-'.length), 10)
    counts.set(id, Math.max(0, (counts.get(id) || 0) - (removal.count || 0)))
  }
  for (const placement of placements || []) {
    if (!placement.locationId || !placement.locationId.startsWith('pasture-')) {
      continue
    }
    const id = parseInt(placement.locationId.slice('pasture-'.length), 10)
    counts.set(id, (counts.get(id) || 0) + (placement.count || 0))
  }

  const hasEmpty = this.farmyard.pastures.some(pasture => (counts.get(pasture.id) || 0) <= 0)
  if (!hasEmpty) {
    return 'At least one pasture must contain no animals'
  }
  return null
}

/**
 * Validate and apply a placement plan from the animal placement modal.
 * @param {Object} plan - The placement plan
 * @param {Array} plan.placements - Array of { locationId, animalType, count }
 * @param {Object} plan.overflow - { cook: { sheep: n, ... }, release: { sheep: n, ... } }
 * @param {Object} plan.incoming - { sheep: n, boar: n, cattle: n } - animals to place
 * @returns {Object} { success: boolean, error?: string, cooked?: { food: n } }
 */
AgricolaPlayer.prototype.applyAnimalPlacements = function(plan) {
  const { placements, overflow, incoming, removals, breedingConstraints } = plan

  const emptyPastureError = this._emptyPasturePlacementError(placements, removals)
  if (emptyPastureError) {
    return { success: false, error: emptyPastureError }
  }

  // Step 1: Apply removals first (if any)
  if (removals && removals.length > 0) {
    for (const r of removals) {
      if (r.count <= 0) {
        continue
      }

      if (r.locationId === 'house') {
        this.housePets[r.animalType] = Math.max(0, (this.housePets[r.animalType] || 0) - r.count)
      }
      else if (r.locationId.startsWith('pasture-')) {
        const pastureId = parseInt(r.locationId.replace('pasture-', ''))
        const pasture = this.farmyard.pastures.find(pa => pa.id === pastureId)
        if (pasture && pasture.animalType === r.animalType) {
          pasture.animalCount -= r.count
          if (pasture.animalCount <= 0) {
            pasture.animalCount = 0
            pasture.animalType = null
          }
        }
      }
      else if (r.locationId.startsWith('stable-')) {
        const [, row, col] = r.locationId.split('-').map(Number)
        const space = this.getSpace(row, col)
        if (space && space.animal === r.animalType) {
          space.animal = null
          space.animalCount = 0
        }
      }
      else if (r.locationId.startsWith('card-')) {
        const cardId = r.locationId.replace('card-', '')
        this.removeCardAnimal(cardId, r.animalType, r.count)
      }
    }
  }

  // Step 2: Re-fetch locations after removals
  const locations = this.getAnimalPlacementLocationsWithAvailability()
  const locationMap = {}
  for (const loc of locations) {
    locationMap[loc.id] = loc
  }

  // Track what we're placing at each location
  const placementsByLocation = {}
  for (const p of placements) {
    if (!placementsByLocation[p.locationId]) {
      placementsByLocation[p.locationId] = {}
    }
    if (!placementsByLocation[p.locationId][p.animalType]) {
      placementsByLocation[p.locationId][p.animalType] = 0
    }
    placementsByLocation[p.locationId][p.animalType] += p.count
  }

  // Validate each placement
  for (const [locId, animalCounts] of Object.entries(placementsByLocation)) {
    const loc = locationMap[locId]
    if (!loc) {
      return { success: false, error: `Unknown location: ${locId}` }
    }

    for (const [animalType, count] of Object.entries(animalCounts)) {
      if (count > loc.availableFor[animalType]) {
        return {
          success: false,
          error: `Cannot place ${count} ${animalType} at ${loc.name} (only ${loc.availableFor[animalType]} available)`,
        }
      }
    }

    const types = Object.keys(animalCounts).filter(t => animalCounts[t] > 0)

    if (loc.perTypeLimits) {
      // Per-type limits: validate each type against its specific limit
      for (const [animalType, count] of Object.entries(animalCounts)) {
        const limit = loc.perTypeLimits[animalType] || 0
        const current = loc.currentAnimals?.[animalType] || 0
        if (count + current > limit) {
          return {
            success: false,
            error: `Cannot place ${count} ${animalType} at ${loc.name} (limit ${limit}, current ${current})`,
          }
        }
      }
    }
    else if (loc.sameTypeOnly) {
      // Same-type-only: no mixing multiple types
      const existingType = loc.currentAnimalType
      if (types.length > 1) {
        return { success: false, error: `Cannot mix animal types at ${loc.name}` }
      }
      const placingType = types[0]
      if (placingType && existingType && existingType !== placingType) {
        return {
          success: false,
          error: `${loc.name} already has ${existingType}, cannot add ${placingType}`,
        }
      }
      const totalPlacing = Object.values(animalCounts).reduce((s, n) => s + n, 0)
      const available = loc.maxCapacity - loc.currentCount
      if (totalPlacing > available) {
        return {
          success: false,
          error: `Cannot place ${totalPlacing} animals at ${loc.name} (only ${available} available)`,
        }
      }
    }
    else if (loc.mixedTypes) {
      // Mixed-type holders: check total across all types doesn't exceed capacity
      const totalPlacing = Object.values(animalCounts).reduce((s, n) => s + n, 0)
      const available = loc.maxCapacity - loc.currentCount
      if (totalPlacing > available) {
        return {
          success: false,
          error: `Cannot place ${totalPlacing} animals at ${loc.name} (only ${available} available)`,
        }
      }
    }
    else {
      // Check that we're not mixing types at a location
      if (types.length > 1) {
        return { success: false, error: `Cannot mix animal types at ${loc.name}` }
      }

      // Check that we're not placing a different type than what's already there
      const placingType = types[0]
      if (placingType && loc.currentAnimalType && loc.currentAnimalType !== placingType) {
        return {
          success: false,
          error: `${loc.name} already has ${loc.currentAnimalType}, cannot add ${placingType}`,
        }
      }
    }
  }

  // Validate accounting: removed + incoming = placed + cooked + released
  const totalRemoved = { sheep: 0, boar: 0, cattle: 0 }
  if (removals) {
    for (const r of removals) {
      totalRemoved[r.animalType] = (totalRemoved[r.animalType] || 0) + r.count
    }
  }

  const totalPlaced = { sheep: 0, boar: 0, cattle: 0 }
  for (const p of placements) {
    totalPlaced[p.animalType] = (totalPlaced[p.animalType] || 0) + p.count
  }

  const totalCooked = overflow?.cook || {}
  const totalReleased = overflow?.release || {}

  // No extra breeding constraint validation needed here — the accounting check
  // below (removed + incoming = placed + cooked + released) is sufficient.
  // Babies haven't been placed yet, so cooking them is valid just like cooking
  // overflow animals in the non-breeding flow.

  // Babies rejected by breeding constraints are never born, so they don't need accounting.
  const acceptedForAccounting = breedingConstraints?.acceptedBabies
  for (const animalType of res.animalTypes) {
    const incomingCount = acceptedForAccounting
      ? (acceptedForAccounting[animalType] || 0)
      : (incoming[animalType] || 0)
    const removed = totalRemoved[animalType] || 0
    const placed = totalPlaced[animalType] || 0
    const cooked = totalCooked[animalType] || 0
    const released = totalReleased[animalType] || 0

    if (removed + incomingCount !== placed + cooked + released) {
      return {
        success: false,
        error: `Must account for all ${animalType}: removed(${removed}) + incoming(${incomingCount}) != placed(${placed}) + cooked(${cooked}) + released(${released})`,
      }
    }
  }

  // All validation passed - apply the placements
  for (const p of placements) {
    if (p.count <= 0) {
      continue
    }

    const loc = locationMap[p.locationId]

    if (loc.type === 'house') {
      this.housePets[p.animalType] = (this.housePets[p.animalType] || 0) + p.count
    }
    else if (loc.type === 'pasture') {
      // Find the pasture and add animals
      const pastureId = parseInt(p.locationId.replace('pasture-', ''))
      const pasture = this.farmyard.pastures.find(pa => pa.id === pastureId)
      if (pasture) {
        if (!pasture.animalType) {
          pasture.animalType = p.animalType
          pasture.animalCount = p.count
        }
        else {
          pasture.animalCount += p.count
        }
      }
    }
    else if (loc.type === 'unfenced-stable') {
      // Find the stable and set its animal
      const [, row, col] = p.locationId.split('-').map(Number)
      const space = this.getSpace(row, col)
      if (space) {
        space.animal = p.animalType
        space.animalCount = (space.animalCount || 0) + p.count
      }
    }
    else if (loc.type === 'card') {
      this.addCardAnimal(loc.cardId, p.animalType, p.count)
    }
  }

  // Apply cooking
  let totalFood = 0
  const cookingImp = this.getCookingImprovement()
  if (cookingImp) {
    for (const [animalType, count] of Object.entries(totalCooked)) {
      if (count > 0) {
        const food = cookingImp.cookingRates[animalType] * count
        this.addResource('food', food)
        totalFood += food
      }
    }
  }

  // Released animals just disappear (no action needed)

  return {
    success: true,
    cooked: totalFood > 0 ? { food: totalFood } : null,
  }
}

AgricolaPlayer.prototype._snapshotAnimalState = function() {
  return {
    housePets: { ...this.housePets },
    pastures: this.farmyard.pastures.map(p => ({
      id: p.id,
      animalType: p.animalType,
      animalCount: p.animalCount,
    })),
    unfencedStables: this.getStableSpaces()
      .filter(s => !this.getPastureAtSpace(s.row, s.col))
      .map(s => {
        const space = this.getSpace(s.row, s.col)
        return {
          row: s.row,
          col: s.col,
          animal: space.animal,
          animalCount: space.animalCount || 0,
        }
      }),
    cardAnimals: JSON.parse(JSON.stringify(this.cardAnimals)),
  }
}

AgricolaPlayer.prototype._restoreAnimalState = function(snapshot) {
  this.housePets = { ...snapshot.housePets }

  for (const ps of snapshot.pastures) {
    const pasture = this.farmyard.pastures.find(p => p.id === ps.id)
    if (pasture) {
      pasture.animalType = ps.animalType
      pasture.animalCount = ps.animalCount
    }
  }

  for (const ss of snapshot.unfencedStables) {
    const space = this.getSpace(ss.row, ss.col)
    if (space) {
      space.animal = ss.animal
      space.animalCount = ss.animalCount
    }
  }

  this.cardAnimals = JSON.parse(JSON.stringify(snapshot.cardAnimals))
}

AgricolaPlayer.prototype.breedAnimals = function() {
  // Consolidate fragmented animals before breeding.
  this._consolidateAnimals()

  // Determine which types can breed
  const pendingBabies = {}
  for (const type of res.animalTypes) {
    const count = this.getTotalAnimals(type)
    const required = this._getBreedingRequirement(type)
    if (count >= required) {
      pendingBabies[type] = 1
    }
  }

  // No breeding possible at all
  if (Object.keys(pendingBabies).length === 0) {
    return { bred: { sheep: 0, boar: 0, cattle: 0 }, pendingBabies: null, needsModal: false }
  }

  // Try auto-placing all babies with snapshot/rollback
  const snapshot = this._snapshotAnimalState()
  const bred = { sheep: 0, boar: 0, cattle: 0 }
  let allPlaced = true

  for (const [type, count] of Object.entries(pendingBabies)) {
    if (this.canPlaceAnimals(type, count)) {
      this.placeAnimals(type, count)
      bred[type] = count
    }
    else {
      allPlaced = false
      break
    }
  }

  if (allPlaced) {
    return { bred, pendingBabies: null, needsModal: false }
  }

  // Not all babies fit - rollback and signal modal needed
  this._restoreAnimalState(snapshot)
  return {
    bred: { sheep: 0, boar: 0, cattle: 0 },
    pendingBabies,
    needsModal: true,
  }
}

/**
 * Consolidate fragmented animals to maximize available capacity.
 * Merges same-type animals from multiple pastures into fewer pastures,
 * and moves animals from unfenced stables into same-type pastures with room.
 * This frees up pastures for other types.
 */
AgricolaPlayer.prototype._consolidateAnimals = function() {
  // 1. Merge same-type pastures: move animals from one pasture to another of
  //    the same type that has room
  for (const pasture of this.farmyard.pastures) {
    if (!pasture.animalType || pasture.animalCount === 0) {
      continue
    }

    for (const other of this.farmyard.pastures) {
      if (other === pasture) {
        continue
      }
      if (other.animalType !== pasture.animalType) {
        continue
      }

      const otherCap = this.getPastureCapacity(other)
      const canMove = Math.min(pasture.animalCount, otherCap - other.animalCount)
      if (canMove > 0) {
        other.animalCount += canMove
        pasture.animalCount -= canMove
        if (pasture.animalCount === 0) {
          pasture.animalType = null
        }
      }
    }
  }

  // 2. Move unfenced stable animals into same-type pastures with room
  for (const stable of this.getStableSpaces()) {
    if (this.getPastureAtSpace(stable.row, stable.col)) {
      continue
    }
    const space = this.getSpace(stable.row, stable.col)
    if (!space.animal) {
      continue
    }

    const type = space.animal
    for (const pasture of this.farmyard.pastures) {
      if (pasture.animalType !== type) {
        continue
      }

      const cap = this.getPastureCapacity(pasture)
      if (pasture.animalCount < cap) {
        pasture.animalCount++
        space.animal = null
        space.animalCount = 0
        break
      }
    }
  }
}

AgricolaPlayer.prototype._getBreedingRequirement = function(type) {
  if (type === 'sheep') {
    for (const card of this.getActiveCards()) {
      if (card.hasHook('modifySheepBreedingRequirement')) {
        return card.callHook('modifySheepBreedingRequirement', this.game, this)
      }
    }
  }
  return 2
}

function housedAnimalTarget(player, additional) {
  const target = {}
  for (const type of res.animalTypes) {
    target[type] = player.getTotalAnimals(type) + (additional[type] || 0)
  }
  return target
}

function tryPlaceAdditional(player, additional) {
  for (const type of res.animalTypes) {
    const count = additional[type] || 0
    if (count <= 0) {
      continue
    }
    if (!player.placeAnimals(type, count)) {
      return false
    }
  }
  return true
}

function clearAnimalLocations(player) {
  for (const type of res.animalTypes) {
    player.housePets[type] = 0
  }
  for (const pasture of player.farmyard.pastures) {
    pasture.animalType = null
    pasture.animalCount = 0
  }
  for (const stable of player.getStableSpaces()) {
    if (player.getPastureAtSpace(stable.row, stable.col)) {
      continue
    }
    const space = player.getSpace(stable.row, stable.col)
    if (!space) {
      continue
    }
    space.animal = null
    space.animalCount = 0
  }
  for (const cardId of Object.keys(player.cardAnimals)) {
    for (const type of res.animalTypes) {
      if (player.cardAnimals[cardId]) {
        player.cardAnimals[cardId][type] = 0
      }
    }
  }
}

function putAnimalsAtLocation(player, loc, counts) {
  for (const type of res.animalTypes) {
    const count = counts[type] || 0
    if (count <= 0) {
      continue
    }

    if (loc.type === 'house') {
      player.housePets[type] = (player.housePets[type] || 0) + count
    }
    else if (loc.type === 'pasture') {
      const pastureId = parseInt(loc.id.replace('pasture-', ''), 10)
      const pasture = player.farmyard.pastures.find(p => p.id === pastureId)
      if (!pasture) {
        continue
      }
      if (!pasture.animalType) {
        pasture.animalType = type
        pasture.animalCount = count
      }
      else {
        pasture.animalCount += count
      }
    }
    else if (loc.type === 'unfenced-stable') {
      const [, row, col] = loc.id.split('-').map(Number)
      const space = player.getSpace(row, col)
      if (!space) {
        continue
      }
      space.animal = type
      space.animalCount = (space.animalCount || 0) + count
    }
    else if (loc.type === 'card') {
      player.addCardAnimal(loc.cardId, type, count)
    }
  }
}

// Assign pastures, the house, stables, and cards so every demanded animal has
// a spot. Per-type card limits are used first. A single-type spot is given to
// one type. A mixed spot's room is split across types. Returns the placements,
// or null when the animals cannot all be kept.
function planAnimalHousing(player, additional) {
  const demand = housedAnimalTarget(player, additional)
  if (res.animalTypes.every(type => demand[type] === 0)) {
    return []
  }

  const locations = player.getAnimalPlacementLocations()
  let reservedPastureId = null
  if (player.mustKeepPastureEmpty()) {
    const pastures = locations.filter(loc => loc.type === 'pasture' && loc.maxCapacity > 0)
    if (pastures.length > 0) {
      pastures.sort((a, b) => a.maxCapacity - b.maxCapacity || String(a.id).localeCompare(String(b.id)))
      reservedPastureId = pastures[0].id
    }
  }

  const plan = []
  const bins = []
  const mixed = []

  for (const loc of locations) {
    if (loc.id === reservedPastureId) {
      continue
    }

    if (loc.perTypeLimits) {
      const counts = {}
      for (const type of res.animalTypes) {
        const take = Math.min(demand[type], loc.perTypeLimits[type] || 0)
        if (take > 0) {
          counts[type] = take
          demand[type] -= take
        }
      }
      if (Object.keys(counts).length > 0) {
        plan.push({ loc, counts })
      }
      continue
    }

    const capacity = loc.maxCapacity || 0
    if (capacity <= 0) {
      continue
    }

    const allowed = loc.allowedTypes && loc.allowedTypes.length > 0
      ? loc.allowedTypes.filter(type => res.animalTypes.includes(type))
      : res.animalTypes.slice()
    if (allowed.length === 0) {
      continue
    }

    if (loc.mixedTypes) {
      mixed.push({ loc, capacity, allowed })
    }
    else {
      bins.push({ loc, capacity, allowed })
    }
  }

  bins.sort((a, b) => b.capacity - a.capacity || String(a.loc.id).localeCompare(String(b.loc.id)))

  if (!assignAnimalBins(bins, 0, demand, mixed, plan, new Set())) {
    return null
  }
  return plan
}

function assignAnimalBins(bins, index, demand, mixed, plan, failed) {
  const key = `${index}:${res.animalTypes.map(type => demand[type]).join(',')}`
  if (failed.has(key)) {
    return false
  }
  if (res.animalTypes.every(type => demand[type] <= 0)) {
    return true
  }
  if (!animalBinsCanCover(bins, index, demand, mixed)) {
    failed.add(key)
    return false
  }

  if (index >= bins.length) {
    const steps = assignMixedAnimalPools(mixed, demand)
    if (!steps) {
      failed.add(key)
      return false
    }
    plan.push(...steps)
    return true
  }

  const bin = bins[index]
  const needy = bin.allowed.filter(type => demand[type] > 0)
  if (needy.length === 0) {
    if (assignAnimalBins(bins, index + 1, demand, mixed, plan, failed)) {
      return true
    }
    failed.add(key)
    return false
  }

  for (const type of needy) {
    const take = Math.min(bin.capacity, demand[type])
    demand[type] -= take
    plan.push({ loc: bin.loc, counts: { [type]: take } })
    if (assignAnimalBins(bins, index + 1, demand, mixed, plan, failed)) {
      return true
    }
    plan.pop()
    demand[type] += take
  }

  failed.add(key)
  return false
}

function animalBinsCanCover(bins, index, demand, mixed) {
  const cap = { sheep: 0, boar: 0, cattle: 0 }
  for (let i = index; i < bins.length; i++) {
    for (const type of bins[i].allowed) {
      cap[type] += bins[i].capacity
    }
  }
  for (const pool of mixed) {
    for (const type of pool.allowed) {
      cap[type] += pool.capacity
    }
  }
  return res.animalTypes.every(type => demand[type] <= cap[type])
}

// Split mixed holders across types. Net flow from each type to each holder is
// how many of that type the holder keeps.
function assignMixedAnimalPools(pools, demand) {
  const types = res.animalTypes.filter(type => demand[type] > 0)
  const need = types.reduce((sum, type) => sum + demand[type], 0)
  if (need === 0) {
    return []
  }

  const usable = pools.filter(pool => pool.capacity > 0 && pool.allowed.some(type => demand[type] > 0))
  if (usable.length === 0) {
    return null
  }

  const typeCount = types.length
  const poolCount = usable.length
  const source = 0
  const sink = typeCount + poolCount + 1
  const nodeCount = sink + 1
  const typeNode = index => index + 1
  const poolNode = index => typeCount + 1 + index
  const residual = Array.from({ length: nodeCount }, () => Array(nodeCount).fill(0))

  types.forEach((type, index) => {
    residual[source][typeNode(index)] = demand[type]
  })
  usable.forEach((pool, poolIndex) => {
    types.forEach((type, typeIndex) => {
      if (pool.allowed.includes(type)) {
        residual[typeNode(typeIndex)][poolNode(poolIndex)] = demand[type]
      }
    })
    residual[poolNode(poolIndex)][sink] = pool.capacity
  })

  let flow = 0
  while (flow < need) {
    const prev = Array(nodeCount).fill(-1)
    const queue = [source]
    prev[source] = source
    for (let head = 0; head < queue.length; head++) {
      const from = queue[head]
      for (let to = 0; to < nodeCount; to++) {
        if (prev[to] === -1 && residual[from][to] > 0) {
          prev[to] = from
          queue.push(to)
        }
      }
    }
    if (prev[sink] === -1) {
      return null
    }

    let added = need - flow
    for (let node = sink; node !== source; node = prev[node]) {
      added = Math.min(added, residual[prev[node]][node])
    }
    for (let node = sink; node !== source; node = prev[node]) {
      const from = prev[node]
      residual[from][node] -= added
      residual[node][from] += added
    }
    flow += added
  }

  const steps = []
  usable.forEach((pool, poolIndex) => {
    const counts = {}
    types.forEach((type, typeIndex) => {
      const used = residual[poolNode(poolIndex)][typeNode(typeIndex)]
      if (used > 0) {
        counts[type] = used
      }
    })
    if (Object.keys(counts).length > 0) {
      steps.push({ loc: pool.loc, counts })
    }
  })
  return steps
}
