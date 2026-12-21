const { sequelize, SavingsGoal, SavingsContribution } = require('../models');
const { toNumber, toCents, fromCents } = require('../utils/money');
const { todayStr, diffDays } = require('../utils/date');
const AppError = require('../utils/AppError');

const goalNotFound = () =>
  new AppError(404, 'Target tabungan tidak ditemukan', 'SAVINGS_GOAL_NOT_FOUND');

const contributionNotFound = () =>
  new AppError(404, 'Setoran tabungan tidak ditemukan', 'CONTRIBUTION_NOT_FOUND');

const serializeContribution = (c) => ({
  id: c.id,
  goalId: c.goalId,
  amount: toNumber(c.amount),
  contributionDate: c.contributionDate,
  note: c.note,
  createdAt: c.createdAt,
  updatedAt: c.updatedAt,
});

/**
 * Hitung progres & status target tabungan (REQ-SAV-4..6, 10).
 * - collectedAmount selalu dihitung dari SUM(savings_contributions.amount)
 * - progressPercent dibatasi maksimal 100%
 * - status: 'Tercapai' jika collected >= target, else 'Berjalan'
 * - isOverdue true & statusLabel 'Terlambat' bila masih 'Berjalan' dan lewat target_date
 */
const buildGoalProgress = (goal, collectedAmount) => {
  const targetAmount = toNumber(goal.targetAmount);
  const targetCents = toCents(targetAmount);
  const collectedCents = toCents(collectedAmount);
  const remainingAmount = fromCents(Math.max(0, targetCents - collectedCents));
  const progressPercent = targetCents > 0 ? Math.min(100, Math.floor((collectedCents * 100) / targetCents)) : 0;
  const status = collectedCents >= targetCents ? 'Tercapai' : 'Berjalan';
  const daysRemaining = goal.targetDate ? diffDays(goal.targetDate) : null;
  const isOverdue = status === 'Berjalan' && daysRemaining !== null && daysRemaining < 0;
  const statusLabel = status === 'Tercapai' ? 'Tercapai' : isOverdue ? 'Terlambat' : 'Berjalan';

  return {
    id: goal.id,
    name: goal.name,
    targetAmount,
    collectedAmount,
    remainingAmount,
    progressPercent,
    targetDate: goal.targetDate,
    daysRemaining,
    status,
    isOverdue,
    statusLabel,
    createdAt: goal.createdAt,
    updatedAt: goal.updatedAt,
  };
};

const getGoalCollectedAmount = async (userId, goalId, transaction) => {
  const total = await SavingsContribution.sum('amount', {
    where: { userId, goalId },
    transaction,
  });
  return toNumber(total);
};

// REQ-SAV-11: daftar semua target beserta progres dan status masing-masing
const list = async (userId) => {
  const [goals, sumRows] = await Promise.all([
    SavingsGoal.findAll({
      where: { userId },
      order: [
        ['createdAt', 'DESC'],
        ['id', 'ASC'],
      ],
    }),
    sequelize.query(
      `SELECT goal_id, COALESCE(SUM(amount), 0)::text AS collected
       FROM savings_contributions
       WHERE user_id = :userId
       GROUP BY goal_id`,
      { type: 'SELECT', replacements: { userId } }
    ),
  ]);

  const sumMap = new Map(sumRows.map((r) => [r.goal_id, toNumber(r.collected)]));
  const items = goals.map((g) => buildGoalProgress(g, sumMap.get(g.id) ?? 0));

  return { goals: items };
};

// Detail target beserta riwayat setoran dan sisa hari (REQ-SAV-5, 10)
const getById = async (userId, id) => {
  const goal = await SavingsGoal.findOne({ where: { id, userId } });
  if (!goal) throw goalNotFound();

  const contributions = await SavingsContribution.findAll({
    where: { userId, goalId: id },
    order: [
      ['contributionDate', 'DESC'],
      ['createdAt', 'DESC'],
      ['id', 'DESC'],
    ],
  });

  const collectedCents = contributions.reduce((sum, c) => sum + toCents(c.amount), 0);
  return {
    ...buildGoalProgress(goal, fromCents(collectedCents)),
    contributions: contributions.map(serializeContribution),
  };
};

// REQ-SAV-1..2: buat target dalam satu DB transaction; initialAmount > 0 menjadi setoran pertama
const create = async (userId, { name, targetAmount, targetDate, initialAmount }) => {
  return sequelize.transaction(async (transaction) => {
    const goal = await SavingsGoal.create(
      { userId, name, targetAmount, targetDate: targetDate ?? null },
      { transaction }
    );

    if (toCents(initialAmount) > 0) {
      await SavingsContribution.create(
        {
          goalId: goal.id,
          userId,
          amount: initialAmount,
          contributionDate: todayStr(),
          note: 'Setoran awal',
        },
        { transaction }
      );
    }

    return buildGoalProgress(goal, initialAmount);
  });
};

// REQ-SAV-7: ubah nama, nominal target, atau tanggal target
const update = async (userId, id, changes) => {
  const goal = await SavingsGoal.findOne({ where: { id, userId } });
  if (!goal) throw goalNotFound();

  await goal.update(changes);
  const collected = await getGoalCollectedAmount(userId, id);
  return buildGoalProgress(goal, collected);
};

// REQ-SAV-8: hapus target beserta seluruh setorannya (via ON DELETE CASCADE)
const remove = async (userId, id) => {
  const goal = await SavingsGoal.findOne({ where: { id, userId } });
  if (!goal) throw goalNotFound();
  await goal.destroy();
};

// REQ-SAV-3, 9: tambah setoran (tidak mengubah saldo sumber uang, anggaran, atau laporan)
const addContribution = async (userId, goalId, { amount, contributionDate, note }) => {
  return sequelize.transaction(async (transaction) => {
    const goal = await SavingsGoal.findOne({ where: { id: goalId, userId }, transaction });
    if (!goal) throw goalNotFound();

    const contribution = await SavingsContribution.create(
      {
        goalId,
        userId,
        amount,
        contributionDate: contributionDate || todayStr(),
        note: note ?? null,
      },
      { transaction }
    );

    const collected = await getGoalCollectedAmount(userId, goalId, transaction);
    return {
      contribution: serializeContribution(contribution),
      goal: buildGoalProgress(goal, collected),
    };
  });
};

// REQ-SAV-6..7: ubah setoran dan hitung ulang progres & status
const updateContribution = async (userId, goalId, cid, changes) => {
  return sequelize.transaction(async (transaction) => {
    const goal = await SavingsGoal.findOne({ where: { id: goalId, userId }, transaction });
    if (!goal) throw goalNotFound();

    const contribution = await SavingsContribution.findOne({
      where: { id: cid, goalId, userId },
      transaction,
    });
    if (!contribution) throw contributionNotFound();

    await contribution.update(changes, { transaction });
    const collected = await getGoalCollectedAmount(userId, goalId, transaction);
    return {
      contribution: serializeContribution(contribution),
      goal: buildGoalProgress(goal, collected),
    };
  });
};

// REQ-SAV-6..7: hapus setoran dan hitung ulang progres & status
const removeContribution = async (userId, goalId, cid) => {
  return sequelize.transaction(async (transaction) => {
    const goal = await SavingsGoal.findOne({ where: { id: goalId, userId }, transaction });
    if (!goal) throw goalNotFound();

    const contribution = await SavingsContribution.findOne({
      where: { id: cid, goalId, userId },
      transaction,
    });
    if (!contribution) throw contributionNotFound();

    await contribution.destroy({ transaction });
    const collected = await getGoalCollectedAmount(userId, goalId, transaction);
    return { goal: buildGoalProgress(goal, collected) };
  });
};

module.exports = {
  buildGoalProgress,
  list,
  getById,
  create,
  update,
  remove,
  addContribution,
  updateContribution,
  removeContribution,
};
