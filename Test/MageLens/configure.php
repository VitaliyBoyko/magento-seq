<?php
/*
 * SPDX-FileCopyrightText: Private Entrepreneur Vitalii Boiko
 * SPDX-License-Identifier: MIT
 */

declare(strict_types=1);

use Magento\Framework\App\Bootstrap;
use Magento\Framework\App\Cache\TypeListInterface;
use Magento\Framework\App\Config\Storage\WriterInterface;
use Magento\Framework\Encryption\EncryptorInterface;
use VitaliiBoiko\Seq\Model\Config\Backend\Url;

$magentoRoot = getcwd() ?: throw new RuntimeException('Cannot resolve the Magento working directory.');
require $magentoRoot . '/app/bootstrap.php';

$objectManager = Bootstrap::create($magentoRoot, $_SERVER)->getObjectManager();
$url = 'http://runner:5341';
$objectManager->create(Url::class)->setValue($url)->beforeSave();

$writer = $objectManager->get(WriterInterface::class);
$writer->save('vitaliiboiko_seq/general/url', $url);
$writer->save(
    'vitaliiboiko_seq/general/password',
    $objectManager->get(EncryptorInterface::class)->encrypt('magelens-test-key')
);
$writer->save('vitaliiboiko_seq/general/enabled', '1');
$objectManager->get(TypeListInterface::class)->cleanType('config');
