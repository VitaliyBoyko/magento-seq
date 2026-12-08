<?php
/*
 * SPDX-FileCopyrightText: Private Entrepreneur Vitalii Boiko
 * SPDX-License-Identifier: MIT
 */

declare(strict_types=1);

namespace Test\SeqFixture\Controller\Event;

use DateTimeImmutable;
use Magento\Framework\App\Action\HttpGetActionInterface;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\Controller\Result\Json;
use Magento\Framework\Controller\Result\JsonFactory;
use Psr\Log\LoggerInterface;
use VitaliiBoiko\Seq\Api\InstrumentationInterface;

class Emit implements HttpGetActionInterface
{
    public function __construct(
        private readonly RequestInterface $request,
        private readonly JsonFactory $resultFactory,
        private readonly InstrumentationInterface $instrumentation,
        private readonly LoggerInterface $logger
    ) {
    }

    public function execute(): Json
    {
        $id = (string) $this->request->getParam('id');
        $this->instrumentation->log(
            'integration.backend.' . $id,
            ['ordered_at' => new DateTimeImmutable('2026-01-02T03:04:05+00:00'), 'items' => [1, 2]],
            'Info'
        );
        $this->logger->warning('integration.monolog.' . $id, ['attempt' => 1]);

        return $this->resultFactory->create()->setData(true);
    }
}
