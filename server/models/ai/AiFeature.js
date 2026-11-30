const { DataTypes } = require("sequelize")
const sequelize = require("../../utils/sequelize")

/**
 * Per-feature AI settings chosen by the admin: on/off, which provider and model
 * to use first. When providerId is empty the enabled providers are tried by priority.
 */
const AiFeature = sequelize.define(
  "AiFeature",
  {
    key: { type: DataTypes.STRING(40), primaryKey: true },
    isEnabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    providerId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: { model: "ai_providers", key: "id" },
      onDelete: "SET NULL",
    },
    model: { type: DataTypes.STRING(120), allowNull: true },
    // Try the other enabled providers when the main one fails
    allowFallback: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    updatedBy: { type: DataTypes.INTEGER, allowNull: true },
  },
  { sequelize, tableName: "ai_features", timestamps: true },
)

module.exports = AiFeature
