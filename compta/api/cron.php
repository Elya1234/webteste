<?php
/* Tâche planifiée quotidienne (hPanel › Avancé › Tâches Cron) :
   php /home/<compte>/domains/<domaine>/public_html/compta/api/cron.php
   Envoie les rappels par e-mail. Refuse d'être appelée depuis le web. */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$_GET['r'] = 'rappels_cron';
$_SERVER['REQUEST_METHOD'] = 'GET';
require __DIR__ . '/index.php';
