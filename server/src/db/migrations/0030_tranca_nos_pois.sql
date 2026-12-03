-- Tranca configurada pelo mestre (#195): desafios antigos de destrancar/arrombar viram tranca
-- unificada, com senha sorteada e estado `emperrada` no lugar de `travado`.
UPDATE `pois`
SET `desafio` = json_object(
  'tipo', 'tranca',
  'descricao', COALESCE(json_extract(`desafio`, '$.descricao'), ''),
  'tranca', json_object(
    'dados', json_object('quantidade', 2, 'faces', 6),
    'tentativasMaximas', 6,
    'arrombar', json_object(
      'dt', COALESCE(json_extract(`desafio`, '$.dt'), 7),
      'pa', 10
    )
  )
)
WHERE json_valid(`desafio`)
  AND json_extract(`desafio`, '$.tipo') IN ('destrancar', 'arrombar');
--> statement-breakpoint
UPDATE `poi_challenges`
SET `estado` = json_object(
  'tipo', 'tranca',
  'senha', json_array(abs(random() % 6) + 1, abs(random() % 6) + 1),
  'tentativasUsadas', COALESCE(json_extract(`estado`, '$.tentativasUsadas'), 0),
  'emperrada', CASE WHEN json_extract(`estado`, '$.travado') = 1 THEN json('true') ELSE json('false') END,
  'progressoArrombar', CASE WHEN json_extract(`estado`, '$.tipo') = 'arrombar' THEN COALESCE(json_extract(`estado`, '$.progresso'), 0) ELSE 0 END,
  'aberta', CASE WHEN json_extract(`estado`, '$.resolvido') = 1 THEN json('true') ELSE json('false') END,
  'historico', json('[]')
)
WHERE json_valid(`estado`)
  AND json_extract(`estado`, '$.tipo') IN ('destrancar', 'arrombar');
--> statement-breakpoint
INSERT OR IGNORE INTO `poi_challenges` (`campaign_id`, `poi_id`, `estado`)
SELECT
  `maps`.`campaign_id`,
  `pois`.`id`,
  json_object(
    'tipo', 'tranca',
    'senha', json_array(abs(random() % 6) + 1, abs(random() % 6) + 1),
    'tentativasUsadas', 0,
    'emperrada', json('false'),
    'progressoArrombar', 0,
    'aberta', json('false'),
    'historico', json('[]')
  )
FROM `pois`
INNER JOIN `maps` ON `maps`.`id` = `pois`.`map_id`
WHERE json_valid(`pois`.`desafio`)
  AND json_extract(`pois`.`desafio`, '$.tipo') = 'tranca';
