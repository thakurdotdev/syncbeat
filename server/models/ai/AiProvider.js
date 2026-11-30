const { DataTypes } = require("sequelize")
const sequelize = require("../../utils/sequelize")

/**
 * An AI provider the admin has connected (OpenAI, Gemini, Groq, ...).
 * Every provider is called through its OpenAI-compatible endpoint, so one client
 * works for all of them. The API key is stored encrypted (see utils/secretBox).
 */
const AiProvider = sequelize.define(
  "AiProvider",
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING(60), allowNull: false },
    kind: { type: DataTypes.STRING(20), allowNull: false },
    baseUrl: { type: DataTypes.STRING(300), allowNull: false },
    apiKeyEnc: { type: DataTypes.TEXT, allowNull: true },
    apiKeyHint: { type: DataTypes.STRING(20), allowNull: true },
    defaultModel: { type: DataTypes.STRING(120), allowNull: false },
    // Lower number = tried first when a feature falls back to another provider
    priority: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 10 },
    isEnabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    // Optional prices (USD per 1M tokens) so the usage page can estimate cost
    inputPricePerM: { type: DataTypes.DECIMAL(10, 4), allowNull: true },
    outputPricePerM: { type: DataTypes.DECIMAL(10, 4), allowNull: true },
    lastTestAt: { type: DataTypes.DATE, allowNull: true },
    lastTestOk: { type: DataTypes.BOOLEAN, allowNull: true },
    lastTestMessage: { type: DataTypes.STRING(300), allowNull: true },
    createdBy: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: { model: "users", key: "userid" },
      onDelete: "SET NULL",
    },
  },
  { sequelize, tableName: "ai_providers", timestamps: true },
)

module.exports = AiProvider
