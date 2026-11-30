-- Reparo de dados (revisão de código, decisão D): o "Descanso do grupo" (+2 PD, #96) gravava PD
-- acima do máximo quando o personagem já estava cheio, e essa ficha deixava de abrir (o schema
-- recusa pd > pdMax). O mesmo vale para o PV. Limita os dois ao máximo da ficha; fichas certas não
-- mudam.
UPDATE `characters`
SET `ficha` = json_set(`ficha`, '$.pd', json_extract(`ficha`, '$.pdMax'))
WHERE json_valid(`ficha`)
  AND json_extract(`ficha`, '$.pd') > json_extract(`ficha`, '$.pdMax');
--> statement-breakpoint
UPDATE `characters`
SET `ficha` = json_set(`ficha`, '$.pv', json_extract(`ficha`, '$.pvMax'))
WHERE json_valid(`ficha`)
  AND json_extract(`ficha`, '$.pv') > json_extract(`ficha`, '$.pvMax');
