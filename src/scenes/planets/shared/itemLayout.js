import { deterministic01 } from '../../../utils/math.js';

export function getFixedSafePosition(index, limit, basePos, safeShipDistance) {
    const u1 = deterministic01(index * 7 + 1);
    const u2 = deterministic01(index * 7 + 2);
    let x = (u1 * 2 - 1) * limit;
    let z = (u2 * 2 - 1) * limit;

    if (Math.hypot(x - basePos.x, z - basePos.z) < safeShipDistance) {
        const angle = deterministic01(index * 7 + 3) * Math.PI * 2;
        const dist = safeShipDistance + 2.5 + deterministic01(index * 7 + 4) * (limit * 0.5);
        x = Math.max(-limit, Math.min(limit, basePos.x + Math.cos(angle) * dist));
        z = Math.max(-limit, Math.min(limit, basePos.z + Math.sin(angle) * dist));
    }
    return { x, z };
}

export function buildPlannedItemList(count, types, target) {
    const n = types.length;

    if (target == null || n === 0) {
        const list = new Array(count);
        for (let i = 0; i < count; i++) {
            const mix = deterministic01(i * 17 + 9);
            const posInRatio = ((i * 0.6180339887498949 + mix * 0.35) % 1 + 1) % 1;
            let acc = 0;
            let chosen = types[n - 1];
            for (const t of types) {
                acc += t.weight;
                if (posInRatio <= acc) {
                    chosen = t;
                    break;
                }
            }
            list[i] = chosen;
        }
        return list;
    }

    const counts = new Array(n).fill(0);
    let assigned = 0;
    for (let t = 0; t < n - 1; t++) {
        counts[t] = Math.round(count * types[t].weight);
        assigned += counts[t];
    }
    counts[n - 1] = Math.max(0, count - assigned);

    let currentSum = 0;
    for (let t = 0; t < n; t++) {
        currentSum += counts[t] * types[t].value;
    }

    let diff = target - currentSum;
    let guard = count * 4;
    const visited = new Set();
    while (diff !== 0 && guard-- > 0) {
        visited.add(diff);
        let bestFrom = -1;
        let bestTo = -1;
        let bestNewDiff = diff;
        let minNewAbsDiff = Infinity;

        for (let from = 0; from < n; from++) {
            if (counts[from] <= 0) continue;
            for (let to = 0; to < n; to++) {
                if (from === to) continue;
                const delta = types[to].value - types[from].value;
                const newDiff = diff - delta;
                if (!visited.has(newDiff) && Math.abs(newDiff) < minNewAbsDiff) {
                    minNewAbsDiff = Math.abs(newDiff);
                    bestNewDiff = newDiff;
                    bestFrom = from;
                    bestTo = to;
                }
            }
        }

        if (bestFrom === -1) break;
        counts[bestFrom]--;
        counts[bestTo]++;
        diff = bestNewDiff;
    }

    const planned = new Array(count);
    let cursor = 0;
    for (let t = 0; t < n; t++) {
        for (let k = 0; k < counts[t]; k++) {
            planned[cursor++] = types[t];
        }
    }

    for (let i = count - 1; i > 0; i--) {
        const j = Math.floor(deterministic01(i * 31 + 17) * (i + 1));
        const tmp = planned[i];
        planned[i] = planned[j];
        planned[j] = tmp;
    }

    return planned;
}

export function buildFurrowSpots(furrowLimit, rows, basePos, safeShipDistance) {
    const spots = [];
    const span = furrowLimit * 2;
    const step = span / rows;
    const zStep = 0.85;

    for (let r = 0; r < rows; r++) {
        const rowCenterX = -furrowLimit + step * (r + 0.5);
        for (let z = -furrowLimit; z <= furrowLimit; z += zStep) {
            if (Math.hypot(rowCenterX - basePos.x, z - basePos.z) < safeShipDistance) {
                continue;
            }
            spots.push({ rowIdx: r, rowCenterX, z });
        }
    }
    return spots;
}

export function buildDefaultPiles(arenaHalfSize, limit, pileCount, basePos, safeShipDistance) {
    const piles = [];
    for (let p = 0; p < pileCount; p++) {
        const radius = 4.5 + ((p * 37) % 30) / 10;
        const angle = p * 2.399963229728653;
        const dist = 12 + ((p * 29) % (arenaHalfSize - 16));
        let px = Math.max(-limit, Math.min(limit, Math.cos(angle) * dist));
        let pz = Math.max(-limit, Math.min(limit, Math.sin(angle) * dist));
        if (Math.hypot(px - basePos.x, pz - basePos.z) < safeShipDistance + radius) {
            const safe = getFixedSafePosition(p * 97 + 11, limit, basePos, safeShipDistance);
            px = safe.x;
            pz = safe.z;
        }
        piles.push({ x: px, z: pz, radius, height: 2.2 + ((p * 19) % 15) / 10 });
    }
    return piles;
}

export function generateFixedLayoutPos(i, itemConfig, arenaHalfSize, limit, basePos, safeShipDistance, piles, furrowSpots = null) {
    if (itemConfig.spawnLayout === 'rows') {
        const furrowLimit = arenaHalfSize - 1.2;
        const maxSpread = 0.48;
        const maxH = itemConfig.rowHeight;
        const spots = furrowSpots && furrowSpots.length > 0
            ? furrowSpots
            : buildFurrowSpots(furrowLimit, Math.max(2, itemConfig.rowCount), basePos, safeShipDistance);

        const spot = spots[i % spots.length];
        const jitterX = (deterministic01(i * 5 + 1) * 2 - 1) * maxSpread;
        const jitterZ = (deterministic01(i * 5 + 2) * 2 - 1) * 0.42;

        let x = Math.max(-furrowLimit, Math.min(furrowLimit, spot.rowCenterX + jitterX));
        let z = Math.max(-furrowLimit, Math.min(furrowLimit, spot.z + jitterZ));

        if (Math.hypot(x - basePos.x, z - basePos.z) < safeShipDistance) {
            x = spot.rowCenterX;
            z = spot.z;
        }

        const normOff = Math.min(1, Math.abs(jitterX) / maxSpread);
        return { x, z, yOffset: (1 - normOff) * maxH };
    }

    const pile = piles[i % piles.length];
    const goldenAngle = i * 2.399963229728653;
    const rNorm = Math.sqrt(((i % 128) + 0.5) / 128);
    let x = Math.max(-limit, Math.min(limit, pile.x + Math.cos(goldenAngle) * rNorm * pile.radius));
    let z = Math.max(-limit, Math.min(limit, pile.z + Math.sin(goldenAngle) * rNorm * pile.radius));
    if (Math.hypot(x - basePos.x, z - basePos.z) < safeShipDistance) {
        const safe = getFixedSafePosition(i, limit, basePos, safeShipDistance);
        x = safe.x;
        z = safe.z;
    }
    return { x, z, yOffset: (1 - rNorm) * pile.height };
}
