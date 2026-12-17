// Estimated heights include the gap after each row. A Fenwick tree stores
// measured corrections so a tall paragraph only changes logarithmically many sums.
const estimate = 66;
const gap = 6;
const buffer = 2;

export class SegmentColumn {
    constructor(element, side, length, updateRow) {
        this.el = element;
        this.side = side;
        this.updateRow = updateRow;
        this.rows = new Map();
        this.canvas = document.createElement('div');
        this.canvas.className = 'al-canvas';
        element.replaceChildren(this.canvas);
        this.reset(Array(length).fill(estimate));
    }

    reset(heights) {
        this.heights = heights;
        this.tree = new Float64Array(heights.length + 1);
        heights.forEach((height, i) => {
            if (height !== estimate) this.adjust(i, height - estimate);
        });
        this.canvas.style.height = this.top(heights.length) + 'px';
    }

    adjust(i, delta) {
        for (let k = i + 1; k < this.tree.length; k += k & -k) this.tree[k] += delta;
    }

    top(i) {
        let y = i * estimate;
        for (let k = i; k > 0; k -= k & -k) y += this.tree[k];
        return y;
    }

    indexAt(y) {
        let lo = 0, hi = this.heights.length;
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (this.top(mid + 1) <= y) lo = mid + 1;
            else hi = mid;
        }
        return Math.min(lo, this.heights.length - 1);
    }

    splice(index, count, size) {
        if (count === size) return;
        this.heights.splice(index, count, ...Array(size).fill(estimate));
        this.reset(this.heights);
    }

    // Synchronize by segment position, independent of wrapping and of how
    // many previously unseen rows have been measured in each column.
    syncFrom(other) {
        const from = other.el;
        const max = from.scrollHeight - from.clientHeight;
        if (!max || !other.heights.length || !this.heights.length) return;
        if (from.scrollTop >= max - 1) {
            this.el.scrollTop = this.el.scrollHeight;
            return;
        }
        const i = other.indexAt(from.scrollTop);
        const part = (from.scrollTop - other.top(i)) / other.heights[i];
        const pos = (i + part) * this.heights.length / other.heights.length;
        const j = Math.min(Math.floor(pos), this.heights.length - 1);
        this.el.scrollTop = this.top(j) + (pos - j) * this.heights[j];
    }

    paint() {
        const { el, rows, heights } = this;
        if (!el.clientWidth) return;
        const atEnd = el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
        if (this.width !== el.clientWidth) {
            this.width = el.clientWidth;
            const anchor = this.indexAt(el.scrollTop);
            this.reset(heights.fill(estimate));
            el.scrollTop = atEnd ? el.scrollHeight : Math.max(0, this.top(anchor));
        }
        const scroll = el.scrollTop;
        const anchor = this.indexAt(scroll);
        const before = this.top(Math.max(anchor, 0));
        const start = Math.max(0, anchor - buffer);
        const end = Math.min(heights.length, this.indexAt(scroll + el.clientHeight) + buffer + 1);
        for (const [i, row] of rows) {
            if (i < start || i >= end) {
                row.remove();
                rows.delete(i);
            }
        }
        for (let i = start; i < end; i++) {
            let row = rows.get(i);
            if (!row) {
                row = document.createElement('button');
                row.type = 'button';
                row.className = 'al-segment';
                row.dataset.side = this.side;
                row.dataset.index = i;
                row.innerHTML = '<span class="al-copy"><small></small><span dir="auto"></span></span><span class="al-dot" title="Drag to connect"></span>';
                rows.set(i, row);
                this.canvas.insertBefore(row, this.canvas.children[i - start] || null);
            }
            this.updateRow(row, this.side, i);
        }

        // Batch layout reads before positioning. Keep the first visible row
        // stationary when measurements above it replace the estimates.
        let changed = false;
        for (const [i, row] of rows) {
            const height = row.getBoundingClientRect().height + gap;
            if (height === heights[i]) continue;
            this.adjust(i, height - heights[i]);
            heights[i] = height;
            changed = true;
        }
        if (changed) {
            this.canvas.style.height = this.top(heights.length) + 'px';
            el.scrollTop = atEnd ? el.scrollHeight : scroll + this.top(anchor) - before;
        }
        for (const [i, row] of rows) {
            const top = this.top(i) + 'px';
            if (row.style.top !== top) row.style.top = top;
        }
        // Absolute rows can temporarily extend the scroll area while being positioned.
        if (atEnd && changed) el.scrollTop = el.scrollHeight;
        if (changed && (this.indexAt(el.scrollTop) < start ||
            this.indexAt(el.scrollTop + el.clientHeight) >= end)) this.paint();
    }

    reveal(i) {
        if (!this.rows.has(i)) {
            this.el.scrollTop = this.top(i);
            this.paint();
        }
        const row = this.rows.get(i);
        row.scrollIntoView({ block: 'nearest' });
        return row;
    }

    center(i) {
        return gap + this.top(i) + (this.heights[i] - gap) / 2 - this.el.scrollTop;
    }
}
