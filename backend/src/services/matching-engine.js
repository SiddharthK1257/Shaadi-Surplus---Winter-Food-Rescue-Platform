const haversineDistance = (lat1, lon1, lat2, lon2) => {
  if (lat1 === undefined || lon1 === undefined || lat2 === undefined || lon2 === undefined) {
    return Infinity;
  }

  const R = 6371; // Earth radius in km
  const toRad = (deg) => (deg * Math.PI) / 180;

  const lat1Rad = toRad(lat1);
  const lat2Rad = toRad(lat2);
  const deltaLat = toRad(lat2 - lat1);
  const deltaLon = toRad(lon2 - lon1);

  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1Rad) * Math.cos(lat2Rad) * Math.sin(deltaLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c * 10) / 10;
};

const calculateTravelTime = (distanceKm, mode = 'driving') => {
  const speeds = {
    driving: 40,
    walking: 5
  };

  const speed = speeds[mode] || 40;
  if (!Number.isFinite(distanceKm)) {
    return {
      minutes: 'N/A',
      assumption: `Conservative ${speed}km/h driving estimate (coordinates unavailable)`,
      mode
    };
  }
  const timeMinutes = Math.round((distanceKm / speed) * 60);

  return {
    minutes: timeMinutes,
    assumption: `Conservative ${speed}km/h driving estimate (actual travel may vary)`,
    mode
  };
};

// Keep alias for callers referencing estimateTravelTime
const estimateTravelTime = (distanceKm, mode = 'driving') => {
  return calculateTravelTime(distanceKm, mode).minutes;
};

const checkFoodPreferenceCompatibility = (foodType, recipientPreference) => {
  if (!recipientPreference) return 75;

  const preference = recipientPreference.toUpperCase();

  switch (foodType) {
    case 'VEG':
      return preference.includes('VEG') || preference.includes('VEGETARIAN') ? 100 : 0;
    case 'NON_VEG':
      return preference.includes('NON_VEG') || preference.includes('MEAT') ? 100 : 0;
    case 'MIXED':
      return 80;
    default:
      return 50;
  }
};

const findSuitableReceivers = (listing, recipientPool, options = {}) => {
  const {
    receiverRadiusKm = 50,
    preferredMode = 'driving'
  } = options;

  const results = [];
  const deadlineRaw = listing.availabilityDeadline || listing.safePickupDeadline;
  const listingServings = listing.estimatedServings || listing.servings || 0;

  recipientPool.forEach(recipient => {
    const distance = haversineDistance(
      listing.latitude,
      listing.longitude,
      recipient.latitude,
      recipient.longitude
    );

    const hasDistance = Number.isFinite(distance);

    if (hasDistance && distance > receiverRadiusKm) {
      results.push({
        receiver: recipient,
        distance,
        travelTime: calculateTravelTime(distance, preferredMode),
        score: 0,
        breakdown: {
          'distance suitability': 0,
          'deadline feasibility': 0,
          'capacity suitability': 0,
          'food preference compatibility': 0,
          notes: 'Outside collection radius'
        },
        deadlineNotes: 'Outside collection radius',
        eligible: false
      });
      return;
    }

    const deadlineDate = new Date(deadlineRaw);
    const now = new Date();
    const hoursUntilDeadline = Number.isNaN(deadlineDate.getTime())
      ? 12
      : (deadlineDate - now) / (1000 * 60 * 60);

    let deadlineFeasibility = 0;
    let deadlineNotes = '';

    if (hoursUntilDeadline <= 0) {
      deadlineFeasibility = 0;
      deadlineNotes = 'Listing expired - cannot collect';
    } else if (hoursUntilDeadline < 1) {
      deadlineFeasibility = 20;
      deadlineNotes = `Very tight: only ${hoursUntilDeadline.toFixed(1)} hours remaining`;
    } else if (hoursUntilDeadline < 4) {
      deadlineFeasibility = 50;
      deadlineNotes = `Tight: ${hoursUntilDeadline.toFixed(1)} hours remaining`;
    } else if (hoursUntilDeadline < 24) {
      deadlineFeasibility = 75;
      deadlineNotes = `Feasible: ${hoursUntilDeadline.toFixed(1)} hours remaining`;
    } else {
      deadlineFeasibility = 100;
      deadlineNotes = `Very feasible: ${hoursUntilDeadline.toFixed(1)} hours remaining`;
    }

    const distanceSuitability = hasDistance
      ? Math.max(0, 100 - ((distance / receiverRadiusKm) * 100))
      : 50;

    const recipientCapacity = recipient.maxPickupCapacity || 100;
    const capacityRatio = Math.min(1, recipientCapacity / Math.max(listingServings, 1));
    const capacitySuitability = capacityRatio * 100;

    const foodCompatibility = checkFoodPreferenceCompatibility(
      listing.foodType,
      recipient.foodPreference
    );

    const overallScore = (
      (distanceSuitability * 0.35) +
      (deadlineFeasibility * 0.35) +
      (capacitySuitability * 0.20) +
      (foodCompatibility * 0.10)
    ).toFixed(2);

    results.push({
      receiver: recipient,
      distance,
      travelTime: calculateTravelTime(distance, preferredMode),
      score: parseFloat(overallScore),
      breakdown: {
        'distance suitability': Math.round(distanceSuitability),
        'deadline feasibility': Math.round(deadlineFeasibility),
        'capacity suitability': Math.round(capacitySuitability),
        'food preference compatibility': Math.round(foodCompatibility)
      },
      deadlineNotes,
      eligible: deadlineFeasibility >= 50 && (!hasDistance || distance <= receiverRadiusKm)
    });
  });

  const eligible = results.filter(r => r.eligible);
  const ineligible = results.filter(r => !r.eligible);

  eligible.sort((a, b) => b.score - a.score);
  ineligible.sort((a, b) => a.distance - b.distance);

  return {
    success: true,
    receivers: [...eligible, ...ineligible],
    totalCount: results.length,
    eligibleCount: eligible.length,
    radiusUsed: receiverRadiusKm,
    scoringModel: '35% distance + 35% deadline + 20% capacity + 10% food preference',
    notes: 'Score is a ranking aid only, not a food-safety guarantee'
  };
};

const formatMatchDisplay = (match, rank = 1) => {
  const { receiver, distance, travelTime, breakdown, deadlineNotes, eligible } = match;

  return {
    rank,
    receiverName: receiver.fullName || receiver.name || 'Unknown',
    distanceKm: distance === Infinity ? 'N/A' : `${distance} km`,
    travelTime: travelTime?.minutes ?? 'N/A',
    travelTimeAssumption: travelTime?.assumption || '',
    availableCapacity: receiver.maxPickupCapacity || 'N/A',
    deadlineNotes: eligible ? deadlineNotes : 'Not eligible - deadline passed or outside radius',
    matchScore: Math.round(match.score),
    scoreBreakdown: breakdown,
    eligibility: eligible ? 'Eligible' : 'Not Eligible'
  };
};

module.exports = {
  haversineDistance,
  calculateDistance: haversineDistance,
  calculateTravelTime,
  estimateTravelTime,
  findSuitableReceivers,
  formatMatchDisplay,
  checkFoodPreferenceCompatibility
};
