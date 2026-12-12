/** Attribute codes as they appear on courses: immersions are prefixed "Imm:". */
export function attributeOptions(attributes) {
  return attributes.map((a) => ({
    value: a.category.toUpperCase().startsWith('IMMERSION') ? `Imm:${a.code}` : a.code,
    code: a.code,
    label: a.description,
    group: a.category.toUpperCase().startsWith('IMMERSION') ? 'Immersions'
      : a.category.toUpperCase().startsWith('GEN') ? 'Gen Ed / Liberal Arts' : 'Major electives',
  }))
}
