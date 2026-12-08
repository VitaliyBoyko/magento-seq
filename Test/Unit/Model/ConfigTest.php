<?php
/*
 * SPDX-FileCopyrightText: Private Entrepreneur Vitalii Boiko
 * SPDX-License-Identifier: MIT
 * License: see LICENSE in the repository root.
 */

declare(strict_types=1);

namespace VitaliiBoiko\Seq\Test\Unit\Model;

use DomainException;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Encryption\EncryptorInterface;
use Magento\Store\Model\ScopeInterface;
use PHPUnit\Framework\TestCase;
use RuntimeException;
use VitaliiBoiko\Seq\Model\Config;
use VitaliiBoiko\Seq\Model\UrlProcessor;

/**
 * Verifies forwarding availability when the current store cannot be resolved.
 */
class ConfigTest extends TestCase
{
    /**
     * An unconfigured website must not interrupt Magento logging.
     */
    public function testIsEnabledReturnsFalseWithoutDefaultWebsite(): void
    {
        $scopeConfig = $this->createMock(ScopeConfigInterface::class);
        $scopeConfig->expects($this->once())
            ->method('isSetFlag')
            ->with('vitaliiboiko_seq/general/enabled', ScopeInterface::SCOPE_STORE)
            ->willThrowException(new DomainException("The default website isn't defined. Set the website and try again."));

        $config = new Config(
            $scopeConfig,
            $this->createStub(EncryptorInterface::class),
            new UrlProcessor()
        );

        $this->assertFalse($config->isEnabled());
    }

    /**
     * Store configuration remains authoritative once a store is available.
     */
    public function testIsEnabledPreservesStoreFlag(): void
    {
        $scopeConfig = $this->createMock(ScopeConfigInterface::class);
        $scopeConfig->expects($this->exactly(2))
            ->method('isSetFlag')
            ->with('vitaliiboiko_seq/general/enabled', ScopeInterface::SCOPE_STORE)
            ->willReturnOnConsecutiveCalls(true, false);

        $config = new Config(
            $scopeConfig,
            $this->createStub(EncryptorInterface::class),
            new UrlProcessor()
        );

        $this->assertTrue($config->isEnabled());
        $this->assertFalse($config->isEnabled());
    }

    /**
     * Unrelated configuration failures retain their original exception.
     */
    public function testIsEnabledPropagatesOtherFailures(): void
    {
        $scopeConfig = $this->createMock(ScopeConfigInterface::class);
        $exception = new RuntimeException('Configuration unavailable.');
        $scopeConfig->expects($this->once())
            ->method('isSetFlag')
            ->willThrowException($exception);

        $config = new Config(
            $scopeConfig,
            $this->createStub(EncryptorInterface::class),
            new UrlProcessor()
        );

        $this->expectExceptionObject($exception);
        $config->isEnabled();
    }
}
