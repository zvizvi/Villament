<?php

declare(strict_types=1);

namespace Zvizvi\Villament;

use Filament\Support\Facades\FilamentAsset;
use Livewire\Features\SupportTesting\Testable;
use Spatie\LaravelPackageTools\Package;
use Spatie\LaravelPackageTools\PackageServiceProvider;
use Zvizvi\Villament\Support\RecordSerializer;
use Zvizvi\Villament\Support\SchemaSerializer;

final class VillamentServiceProvider extends PackageServiceProvider
{
    public static string $name = 'villament';

    public function configurePackage(Package $package): void
    {
        $package
            ->name(self::$name)
            ->hasConfigFile()
            ->hasViews();
    }

    public function packageRegistered(): void
    {
        $this->app->bind(SchemaSerializer::class, function (): SchemaSerializer {
            return new SchemaSerializer(
                columnSerializers: $this->columnSerializerChain(),
                // `null` = no package override: each table's own
                // `searchDebounce()` wins.
                debounceMs: ($debounceMs = config('villament.debounce_ms')) === null ? null : (int) $debounceMs,
            );
        });

        // Only ever resolved for a table that opted in to resizable columns.
        $this->app->bindIf(Contracts\ColumnWidthStore::class, Support\SessionColumnWidthStore::class);

        $this->app->bind(RecordSerializer::class, function (): RecordSerializer {
            return new RecordSerializer($this->columnSerializerChain());
        });
    }

    /**
     * @return list<Support\ColumnSerializers\ColumnSerializer>
     */
    private function columnSerializerChain(): array
    {
        return [
            ...array_map(app(...), config('villament.column_serializers', [])),
            new Support\ColumnSerializers\IconColumnSerializer,
            new Support\ColumnSerializers\ImageColumnSerializer,
            new Support\ColumnSerializers\TextColumnSerializer,
            new Support\ColumnSerializers\HtmlColumnSerializer,
        ];
    }

    public function packageBooted(): void
    {
        // After every provider has booted, so these replace the record
        // assertions Filament's TablesServiceProvider mixes in (last wins).
        if (class_exists(Testable::class)) {
            $this->app->booted(function (): void {
                Testable::mixin(new Testing\TestsVillamentRecords);
            });
        }

        FilamentAsset::register([
            // Content-hashed version so a rebuilt bundle busts the browser
            // cache automatically (the default `?v=` is the composer package
            // version, stable for dev-main installs — see ContentHashedJs).
            Support\Assets\ContentHashedJs::make('villament', __DIR__.'/../dist/villament.js'),
            // `ClientRepeater`'s Alpine component, loaded on demand by `x-load`
            // exactly like Filament's own `repeater` component.
            Support\Assets\ContentHashedAlpineComponent::make('client-repeater', __DIR__.'/../dist/components/client-repeater.js'),
            // Resizable columns (`VillamentPlugin::resizableColumns()`): an ES
            // module the island imports only where the feature is on. Never
            // in the page of a panel that did not opt in.
            Support\Assets\ContentHashedJs::make('resizable-columns', __DIR__.'/../dist/components/resizable-columns.js')
                ->module()
                ->loadedOnRequest(),
        ], package: 'zvizvi/villament');
    }
}
