"use strict";
/**
 * Threat Detection System
 *
 * Comprehensive security threat detection for the application.
 * Exports all detectors and the main service.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SessionThreatDetector = exports.AttackPatternDetector = exports.GeographicThreatDetector = exports.BehaviorThreatDetector = exports.NetworkThreatDetector = exports.AutoActionStrategy = exports.ThreatDetectionService = void 0;
var ThreatDetectionService_1 = require("./ThreatDetectionService");
Object.defineProperty(exports, "ThreatDetectionService", { enumerable: true, get: function () { return ThreatDetectionService_1.ThreatDetectionService; } });
var AutoActionStrategy_1 = require("./AutoActionStrategy");
Object.defineProperty(exports, "AutoActionStrategy", { enumerable: true, get: function () { return AutoActionStrategy_1.AutoActionStrategy; } });
__exportStar(require("./types"), exports);
// Individual detectors (for testing or custom use)
var NetworkThreatDetector_1 = require("./detectors/NetworkThreatDetector");
Object.defineProperty(exports, "NetworkThreatDetector", { enumerable: true, get: function () { return NetworkThreatDetector_1.NetworkThreatDetector; } });
var BehaviorThreatDetector_1 = require("./detectors/BehaviorThreatDetector");
Object.defineProperty(exports, "BehaviorThreatDetector", { enumerable: true, get: function () { return BehaviorThreatDetector_1.BehaviorThreatDetector; } });
var GeographicThreatDetector_1 = require("./detectors/GeographicThreatDetector");
Object.defineProperty(exports, "GeographicThreatDetector", { enumerable: true, get: function () { return GeographicThreatDetector_1.GeographicThreatDetector; } });
var AttackPatternDetector_1 = require("./detectors/AttackPatternDetector");
Object.defineProperty(exports, "AttackPatternDetector", { enumerable: true, get: function () { return AttackPatternDetector_1.AttackPatternDetector; } });
var SessionThreatDetector_1 = require("./detectors/SessionThreatDetector");
Object.defineProperty(exports, "SessionThreatDetector", { enumerable: true, get: function () { return SessionThreatDetector_1.SessionThreatDetector; } });
//# sourceMappingURL=index.js.map