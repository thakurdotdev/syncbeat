const { DataTypes } = require("sequelize")
const sequelize = require("../../utils/sequelize")

/** One row per AI call (successful or not). Powers the admin usage and cost page. */
const AiUsageLog = sequelize.define(
  "AiUsageLog",
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    feature: { type: DataTypes.STRING(40), allowNull: false },
    providerId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: { model: "ai_providers", key: "id" },
      onDelete: "SET NULL",
    },
    providerName: { type: DataTypes.STRING(60), allowNull: true },
    model: { type: DataTypes.STRING(120), allowNull: true },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: { model: "users", key: "userid" },
      onDelete: "SET NULL",
    },
    groupId: { type: DataTypes.STRING(60), allowNull: true },
    promptTokens: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    completionTokens: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    // Cost is worked out when the call happens, using the provider's prices at that time
    costUsd: { type: DataTypes.DECIMAL(12, 6), allowNull: false, defaultValue: 0 },
    latencyMs: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    success: { type: DataTypes.BOOLEAN, allowNull: false },
    usedFallback: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    error: { type: DataTypes.STRING(300), allowNull: true },
  },
  {
    sequelize,
    tableName: "ai_usage_logs",
    timestamps: true,
    updatedAt: false,
    indexes: [{ fields: ["createdAt"] }, { fields: ["feature"] }, { fields: ["providerId"] }],
  },
)

module.exports = AiUsageLog
