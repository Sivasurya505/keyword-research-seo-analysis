/**
 * Safe inline SVG horizontal bar chart renderer (no external CDN, no innerHTML).
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  if (text !== undefined) {
    node.textContent = String(text);
  }
  return node;
}

export function renderHorizontalBarChart(items, { valueSuffix = '', color = '#2563eb' } = {}) {
  const safeItems = Array.isArray(items) ? items.filter((i) => i && typeof i.value === 'number') : [];
  if (!safeItems.length) {
    const empty = document.createElement('p');
    empty.className = 'helper-text';
    empty.textContent = 'No chart data available.';
    return empty;
  }

  const labelWidth = 170;
  const barAreaWidth = 340;
  const valueWidth = 76;
  const rowHeight = 30;
  const paddingY = 10;
  const width = labelWidth + barAreaWidth + valueWidth;
  const height = paddingY * 2 + safeItems.length * rowHeight;
  const maxValue = Math.max(...safeItems.map((i) => i.value), 1);

  const svg = svgEl('svg', {
    class: 'bar-chart',
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': 'Comparison bar chart'
  });

  safeItems.forEach((item, idx) => {
    const y = paddingY + idx * rowHeight;
    const rawLabel = String(item.label || '');
    const truncated = rawLabel.length > 24 ? `${rawLabel.slice(0, 22)}...` : rawLabel;
    const barWidth = Math.max(2, (item.value / maxValue) * barAreaWidth);

    svg.appendChild(
      svgEl(
        'text',
        {
          x: labelWidth - 10,
          y: y + 17,
          'text-anchor': 'end',
          fill: '#334155',
          'font-size': '12',
          'font-family': 'system-ui, -apple-system, sans-serif'
        },
        truncated
      )
    );

    svg.appendChild(
      svgEl('rect', {
        x: labelWidth,
        y: y + 5,
        width: barAreaWidth,
        height: 16,
        rx: 4,
        fill: '#f1f5f9'
      })
    );

    svg.appendChild(
      svgEl('rect', {
        x: labelWidth,
        y: y + 5,
        width: barWidth.toFixed(1),
        height: 16,
        rx: 4,
        fill: item.color || color
      })
    );

    svg.appendChild(
      svgEl(
        'text',
        {
          x: labelWidth + barAreaWidth + 8,
          y: y + 17,
          fill: '#0f172a',
          'font-size': '12',
          'font-weight': '600',
          'font-family': 'system-ui, -apple-system, sans-serif'
        },
        `${item.value}${valueSuffix}`
      )
    );
  });

  const wrap = document.createElement('div');
  wrap.className = 'chart-wrap';
  wrap.appendChild(svg);
  return wrap;
}
