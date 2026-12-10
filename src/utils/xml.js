// JS объектісін XML-ге түрлендіру (сыртқы кітапханасыз)
function escape(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toXml(name, value, indent = '') {
  if (value === null || value === undefined) return `${indent}<${name}/>\n`;

  if (Array.isArray(value)) {
    // courses -> <courses><course>...</course></courses>
    const itemName = name.endsWith('s') ? name.slice(0, -1) : 'item';
    const inner = value.map((v) => toXml(itemName, v, indent + '  ')).join('');
    return `${indent}<${name}>\n${inner}${indent}</${name}>\n`;
  }

  if (typeof value === 'object') {
    const inner = Object.entries(value).map(([k, v]) => toXml(k, v, indent + '  ')).join('');
    return `${indent}<${name}>\n${inner}${indent}</${name}>\n`;
  }

  return `${indent}<${name}>${escape(value)}</${name}>\n`;
}

module.exports = (rootName, data) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n${toXml(rootName, data)}`;
