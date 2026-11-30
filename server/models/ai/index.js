const AiProvider = require("./AiProvider")
const AiFeature = require("./AiFeature")
const AiUsageLog = require("./AiUsageLog")

AiFeature.belongsTo(AiProvider, { foreignKey: "providerId", as: "provider" })
AiUsageLog.belongsTo(AiProvider, { foreignKey: "providerId", as: "provider" })

module.exports = { AiProvider, AiFeature, AiUsageLog }
