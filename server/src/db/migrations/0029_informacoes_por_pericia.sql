-- Informações separadas por perícia (#193): cada informação do ponto de interesse passa a ter a sua
-- perícia, e a DT sai da perícia do ponto (ela fica só em cada informação).
-- 1. Ponto com informações e sem perícia nenhuma: ganha Percepção, para a informação ter de onde vir.
UPDATE `pois`
SET `pericias` = '[{"periciaId":"percepcao"}]'
WHERE json_valid(`pericias`)
  AND json_array_length(`pericias`) = 0
  AND json_valid(`informacoes`)
  AND json_array_length(`informacoes`) > 0;
--> statement-breakpoint
-- 2. Informação sem perícia vai para a primeira perícia do ponto.
UPDATE `pois`
SET `informacoes` = (
  SELECT json_group_array(
    CASE
      WHEN json_extract(info.value, '$.periciaId') IS NULL
        THEN json_set(info.value, '$.periciaId', json_extract(`pois`.`pericias`, '$[0].periciaId'))
      ELSE json(info.value)
    END
  )
  FROM json_each(`pois`.`informacoes`) AS info
)
WHERE json_valid(`informacoes`)
  AND json_array_length(`informacoes`) > 0;
--> statement-breakpoint
-- 3. A perícia do ponto perde a DT.
UPDATE `pois`
SET `pericias` = (
  SELECT json_group_array(json_remove(p.value, '$.dt'))
  FROM json_each(`pois`.`pericias`) AS p
)
WHERE json_valid(`pericias`)
  AND json_array_length(`pericias`) > 0;
