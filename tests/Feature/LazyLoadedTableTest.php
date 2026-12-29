<?php

declare(strict_types=1);

use Filament\Tables\Table;
use Illuminate\Support\HtmlString;
use Zvizvi\Villament\Tests\Fixtures\Models\User;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\get;
use function Pest\Laravel\getJson;

/**
 * `deferLoading()` / `lazyLoaded()`: the page is sent without the first page
 * of records, so the query runs after the page is on screen, as in stock
 * (`wire:init="loadTable"`). The island asks the data endpoint for it.
 */
/**
 * @return array<string, mixed>
 */
function lazyIslandConfig(string $url): array
{
    $html = get($url)->assertOk()->getContent();
    preg_match('/<script type="application\/json" data-villament-config>(.*?)<\/script>/s', $html, $matches);

    return json_decode(html_entity_decode($matches[1]), true, flags: JSON_THROW_ON_ERROR);
}

beforeEach(function (): void {
    actingAs(User::factory()->admin()->create(['status' => 'active']));
});

it('sends a lazily loaded table without its first page', function (): void {
    User::factory()->count(3)->create();

    $config = lazyIslandConfig('/admin/users/lazy');

    expect($config['initialData'])->toBeNull()
        ->and($config['isReordering'])->toBeFalse();
});

it('serves the first page of a lazily loaded table from the endpoint', function (): void {
    User::factory()->count(3)->create();

    $config = lazyIslandConfig('/admin/users/lazy');

    expect(getJson($config['endpoint'])->assertOk()->json('meta.total'))->toBe(4);
});

it('still inlines the first page of a table that is not lazily loaded', function (): void {
    User::factory()->count(3)->create();

    expect(lazyIslandConfig('/admin/users/vue')['initialData']['records'])->toHaveCount(4);
});

it('sends the loading state stock draws until the first page arrives, byte for byte', function (?string $placeholder): void {
    if ($placeholder !== null) {
        Table::configureUsing(fn (Table $table): Table => $table->loadingPlaceholder(new HtmlString($placeholder)));
    }

    $stockHtml = get('/admin/users/stock-lazy')->assertOk()->getContent();
    $islandHtml = lazyIslandConfig('/admin/users/lazy')['loadingStateHtml'];

    $document = new DOMDocument;
    @$document->loadHTML('<?xml encoding="utf-8">'.$stockHtml);
    $stockElement = (new DOMXPath($document))->query('//*[@class="fi-ta-table-loading-ctn"]')->item(0);

    $island = new DOMDocument;
    @$island->loadHTML('<?xml encoding="utf-8">'.$islandHtml);
    $body = $island->getElementsByTagName('body')->item(0);

    // The whole element and only it: contained verbatim in stock's page, and
    // the same tree once parsed.
    expect($stockHtml)->toContain($islandHtml)
        ->and($body->childNodes)->toHaveCount(1)
        ->and($island->saveHTML($body->firstChild))->toBe($document->saveHTML($stockElement));

    if ($placeholder !== null) {
        expect($islandHtml)->toContain($placeholder);
    }
})->with([
    'the default' => [null],
    'a custom loadingPlaceholder()' => ['<div class="custom"><div>Fetching</div></div>'],
]);

it('sends no loading state for a table that is not lazily loaded', function (): void {
    expect(lazyIslandConfig('/admin/users/vue')['loadingStateHtml'])->toBeNull();
});
