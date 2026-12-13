<template>
  <div class="tessia-snoopers">
    <div class="reward-list">
      <div v-for="(label, index) in rewards"
           :key="index"
           class="reward"
           :class="rewardClass(index)">
        <span class="mark" :title="tokenTitle(index)">{{ index < claimed.length ? '*' : '' }}</span>
        <span class="reward-copy">
          <span class="reward-title">{{ label }}</span>
          <span class="reward-state">{{ stateLabel(index) }}</span>
        </span>
      </div>
    </div>
    <div class="still-out">
      <span class="still-label">Still at 2</span>
      <span v-if="tracks.length">
        <span v-for="faction in tracks"
              :key="faction"
              class="track-token"
              :title="trackTitle(faction)">* {{ factionLabel(faction) }}</span>
      </span>
      <span v-else class="still-none">Every Snooper has been collected</span>
    </div>
  </div>
</template>

<script>
const FACTION_LABELS = {
  emperor: 'Emperor',
  guild: 'Spacing Guild',
  'bene-gesserit': 'Bene Gesserit',
  fremen: 'Fremen',
}

export default {
  name: 'DuneTessiaSnoopers',

  props: {
    rewards: { type: Array, required: true },
    claimed: { type: Array, default: () => [] },
    tracks: { type: Array, default: () => [] },
  },

  methods: {
    factionLabel(faction) {
      return FACTION_LABELS[faction] || faction
    },

    rewardClass(index) {
      if (index < this.claimed.length) {
        return 'is-taken'
      }
      if (index === this.claimed.length) {
        return 'is-next'
      }
      return 'is-later'
    },

    stateLabel(index) {
      if (index < this.claimed.length) {
        return `From ${this.factionLabel(this.claimed[index])}`
      }
      if (index === this.claimed.length) {
        return 'Next'
      }
      return 'Later'
    },

    tokenTitle(index) {
      if (index < this.claimed.length) {
        return `Snooper from ${this.factionLabel(this.claimed[index])}`
      }
      if (index === this.claimed.length) {
        return 'The next Snooper you reach covers this reward'
      }
      return 'Still uncovered'
    },

    trackTitle(faction) {
      return `Snooper at 2 Influence with the ${this.factionLabel(faction)}`
    },
  },
}
</script>

<style scoped>
.tessia-snoopers {
  display: flex;
  flex-direction: column;
  gap: .35em;
}

.reward-list {
  display: flex;
  flex-direction: column;
  gap: .2em;
}

.reward {
  display: flex;
  align-items: baseline;
  gap: .35em;
  padding: .15em .2em;
  border-radius: .2em;
}

.reward.is-next {
  background: #e7f6f2;
}

.reward.is-taken .reward-title {
  color: #6a5a48;
}

.reward.is-later {
  opacity: .72;
}

.mark {
  width: .7em;
  flex: none;
  color: #0e6b62;
  font-weight: 700;
  text-align: center;
}

.reward-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.reward-title {
  font-size: .85em;
  font-weight: 600;
  color: #2c2416;
}

.reward-state {
  font-size: .72em;
  color: #8a7a68;
}

.is-next .reward-state {
  color: #0e6b62;
  font-weight: 700;
}

.still-out {
  display: flex;
  align-items: baseline;
  gap: .4em;
  flex-wrap: wrap;
}

.still-label {
  font-size: .72em;
  font-weight: 700;
  letter-spacing: .03em;
  text-transform: uppercase;
  color: #8a7a68;
}

.track-token {
  margin-right: .45em;
  color: #0e6b62;
  font-size: .8em;
  font-weight: 700;
}

.still-none {
  font-size: .75em;
  color: #8a7a68;
}
</style>
