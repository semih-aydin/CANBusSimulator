/* Circular automotive telemetry gauge */
export default function Gauge({ label, value, min, max, unit, renk = "#f59e0b" }) {
  const startAngle = 135;
  const sweepAngle = 270;

  const safeValue = value == null || Number.isNaN(value) ? min : value;
  const ratio = max === min ? 0 : Math.min(Math.max((safeValue - min) / (max - min), 0), 1);
  const angle = startAngle + ratio * sweepAngle;

  const r = 74;
  const cx = 96;
  const cy = 96;

  function pointAt(deg, radius = r) {
    const rad = (deg * Math.PI) / 180;
    return {
      x: cx + radius * Math.cos(rad),
      y: cy + radius * Math.sin(rad),
    };
  }

  function arcPath(start, end) {
    const b = pointAt(start);
    const e = pointAt(end);
    const largeArc = end - start > 180 ? 1 : 0;
    return `M ${b.x} ${b.y} A ${r} ${r} 0 ${largeArc} 1 ${e.x} ${e.y}`;
  }

  const needle = pointAt(angle, r - 6);

  return (
    <div style={{ textAlign: "center", width: "172px" }}>
      <svg width="172" height="162" viewBox="0 0 192 180">
        <path
          d={arcPath(startAngle, startAngle + sweepAngle)}
          fill="none"
          stroke="#1f242c"
          strokeWidth="8"
          strokeLinecap="butt"
        />
        {ratio > 0 && (
          <path
            d={arcPath(startAngle, angle)}
            fill="none"
            stroke={renk}
            strokeWidth="8"
            strokeLinecap="butt"
          />
        )}
        <line
          x1={cx}
          y1={cy}
          x2={needle.x}
          y2={needle.y}
          stroke="#e6e9ef"
          strokeWidth="2"
        />
        <circle cx={cx} cy={cy} r="4" fill={renk} />
        <text
          x={cx}
          y={cy + 34}
          textAnchor="middle"
          fill="#e6e9ef"
          fontSize="22"
          fontWeight="600"
          className="mono"
        >
          {safeValue}
        </text>
        <text
          x={cx}
          y={cy + 52}
          textAnchor="middle"
          fill="#555d6b"
          fontSize="11"
          className="mono"
        >
          {unit}
        </text>
      </svg>
      <div
        className="mono"
        style={{ color: "#8b94a3", fontSize: "11px", letterSpacing: "1.5px", marginTop: "-6px" }}
      >
        {label}
      </div>
    </div>
  );
}
