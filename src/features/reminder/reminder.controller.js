export function createReminderController(service) {
  const wrap = (fn) => (req, res) => {
    Promise.resolve(fn(req, res)).catch((err) => {
      const status = err.status || 500;
      res.status(status).json({ ok: false, error: err.message || "Server error" });
    });
  };

  const list = wrap(async (req, res) => {
    const items = await service.getAll();
    res.json({ ok: true, items });
  });

  // ✅ 기존 포맷 저장
  // body: { title, dateKey, hour, minute, notifyBeforeMin, repeat }
  // + 호환: { text, dueAt }
  const add = wrap(async (req, res) => {
    const item = await service.add(req.body || {});
    res.status(201).json({ ok: true, item });
  });

  const remove = wrap(async (req, res) => {
    const { id } = req.params;
    const out = await service.remove(id);
    res.json(out);
  });

  // firedAt을 서버에서 찍어줌 (알림 루프에서 호출하거나 수동 테스트용)
  const fired = wrap(async (req, res) => {
    const { id } = req.params;
    const item = await service.markFired(id);
    res.json({ ok: true, item });
  });

  const clearFired = wrap(async (req, res) => {
    const out = await service.clearFired();
    res.json(out);
  });

  // 지금 당장 울려야 하는 것 확인(디버그용)
  const dueNow = wrap(async (req, res) => {
    const items = await service.dueNow(Date.now());
    res.json({ ok: true, items });
  });

  return { list, add, remove, fired, clearFired, dueNow };
}