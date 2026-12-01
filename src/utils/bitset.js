export function encodeBitset(activeArr) {
    const bytes = new Uint8Array(Math.ceil(activeArr.length / 8));
    for (let i = 0; i < activeArr.length; i++) {
        if (activeArr[i]) bytes[i >> 3] |= (1 << (i & 7));
    }
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
}

export function decodeBitset(base64, count) {
    try {
        const bin = atob(base64);
        const arr = new Uint8Array(count);
        for (let i = 0; i < count; i++) {
            const b = i >> 3;
            if (b < bin.length) arr[i] = (bin.charCodeAt(b) >> (i & 7)) & 1;
        }
        return arr;
    } catch {
        return null;
    }
}
