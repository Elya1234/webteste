<?php
/* Adresse de retour après l'autorisation sur le site de la banque
   (à déclarer dans les « Redirect URLs » de l'application Enable Banking). */
$_GET['r'] = 'banque_retour';
require __DIR__ . '/index.php';
