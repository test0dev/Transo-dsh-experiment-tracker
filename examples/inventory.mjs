// Explicit demo only. Never assign mock positions to imported stock.
export async function inventoryExample(run) {
  const name = '演示库 · 物料位置'
  const code = 'DEMO-LABEL'
  const { tree } = await run('storage.tree')
  if (tree.some(node => node.name === name) || (await run('materials.list', { q: code })).items.some(m => m.code === code))
    throw new Error('演示库或演示物料已存在')
  const root = await run('storage.add', { name, note: '模拟位置，不对应实际库存' })
  const cabinet = await run('storage.add', { parent: root.id, name: '耗材柜' })
  const shelf = await run('storage.add', { parent: cabinet.id, name: '第一层' })
  const { items: [a, b] } = await run('storage.add-positions', {
    parent: shelf.id, names: ['A01', 'A02'], capacity: 2,
  })
  const material = await run('materials.create', {
    code, name: '【演示】样品标签纸', category: '演示耗材', baseUnit: '卷',
    locationId: a.id, note: '仅供展示默认位置和分批存放，无实际库存。',
  })
  await run('batches.receive', { material: material.id, lotNo: 'DEMO-01', qty: 3 })
  await run('batches.receive', { material: material.id, lotNo: 'DEMO-02', qty: 2, locationId: b.id })
  return run('materials.get', { id: material.id })
}
