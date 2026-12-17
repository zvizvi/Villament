<?php

declare(strict_types=1);

use Filament\Actions\Action;
use Filament\Actions\ActionGroup;
use Filament\Actions\BulkAction;
use Filament\Actions\BulkActionGroup;
use Filament\Actions\CreateAction;
use Filament\Support\Enums\Alignment;
use Filament\Tables\Enums\RecordActionsPosition;
use Illuminate\Contracts\Support\Htmlable;
use Illuminate\Support\HtmlString;
use Zvizvi\Villament\Tests\Fixtures\Models\User;
use Zvizvi\Villament\Tests\Fixtures\Resources\Users\Pages\VueListUsers;
use Zvizvi\Villament\Tests\Fixtures\Resources\Users\UserResource;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\getJson;
use function Pest\Livewire\livewire;

/**
 * Everything the Tables "Actions" docs page promises that the island has to
 * carry across the wire: where actions sit, how their triggers look, and the
 * full record-selection API.
 */
beforeEach(function (): void {
    actingAs(User::factory()->admin()->create(['name' => 'Acting User', 'status' => 'active']));
});

afterEach(function (): void {
    UserResource::$recordClasses = null;
    UserResource::$emptyState = null;
    UserResource::$emptyStateHeading = null;
    UserResource::$emptyStateDescription = null;
    UserResource::$emptyStateActions = null;
    UserResource::$header = null;
    UserResource::$heading = null;
    UserResource::$description = null;
    UserResource::$headerActions = null;
    UserResource::$toolbarActions = null;
    UserResource::$recordActionsPosition = null;
    UserResource::$recordActionsAlignment = null;
    UserResource::$recordActionsColumnLabel = null;
    UserResource::$modifyUngroupedRecordActions = null;
    UserResource::$selectable = null;
    UserResource::$maxSelectableRecords = null;
    UserResource::$selectCurrentPageOnly = false;
    UserResource::$selectGroupsOnly = false;
    UserResource::$disabledSelection = false;
    UserResource::$checksIfRecordIsSelectable = false;
});

/**
 * The island config, read back out of the rendered page.
 *
 * @return array<string, mixed>
 */
function tableActionsConfig(): array
{
    $html = livewire(VueListUsers::class)->html();
    preg_match('/<script type="application\/json" data-villament-config>(.*?)<\/script>/s', $html, $matches);

    return json_decode($matches[1], true, flags: JSON_THROW_ON_ERROR);
}

/**
 * @return array<string, mixed> The named record's full payload.
 */
function tableActionsRecord(string $name): array
{
    return getJson('/admin/villament/users/data?columnSearches[name]='.urlencode($name))
        ->assertOk()
        ->json('records.0');
}

/**
 * One action's COMPLETE trigger for the named record — the response-level
 * defaults with the record's own differences laid over them, exactly as the
 * client reconstructs it. A single-record response factors everything out to
 * the defaults, so reading `records.0.actions` alone would find `[]`.
 *
 * @return array<string, mixed>
 */
function tableActionsTrigger(string $name, string $action): array
{
    $payload = getJson('/admin/villament/users/data?columnSearches[name]='.urlencode($name))
        ->assertOk()
        ->json();

    return [
        ...($payload['actionDefaults'][$action] ?? []),
        ...($payload['records'][0]['actions'][$action] ?? []),
    ];
}

describe('header actions', function (): void {
    it('serializes the table heading, description and header-actions position', function (): void {
        UserResource::$heading = 'All users';
        UserResource::$description = 'Everyone with an account';

        $header = tableActionsConfig()['schema']['header'];

        expect($header['heading'])->toBe('All users')
            ->and($header['description'])->toBe('Everyone with an account')
            // Filament's default when `headerActionsPosition()` is never called.
            ->and($header['actionsPosition'])->toBe('Adaptive');
    });

    it('serializes header actions in definition order, flagging the bulk ones', function (): void {
        UserResource::$headerActions = fn (): array => [
            CreateAction::make(),
            BulkAction::make('archiveSelected')->action(fn () => null),
        ];

        $header = tableActionsConfig()['schema']['actions']['header'];

        expect($header)->toHaveCount(2)
            ->and($header[0]['name'])->toBe('create')
            ->and($header[0]['bulk'])->toBeFalse()
            ->and($header[1]['name'])->toBe('archiveSelected')
            // Stock hides a bulk trigger until something is selected
            // (`x-show="getSelectedRecordsCount()"`); the flag is what drives
            // the same thing in the island.
            ->and($header[1]['bulk'])->toBeTrue();
    });

    it('marks a whole BulkActionGroup in the header as bulk, and a mixed group as not', function (): void {
        UserResource::$headerActions = fn (): array => [
            BulkActionGroup::make([
                BulkAction::make('bulkOne')->action(fn () => null),
            ]),
            ActionGroup::make([
                Action::make('plainOne')->action(fn () => null),
                BulkAction::make('bulkTwo')->action(fn () => null),
            ]),
        ];

        $header = tableActionsConfig()['schema']['actions']['header'];

        expect($header[0]['type'])->toBe('group')
            ->and($header[0]['bulk'])->toBeTrue()
            ->and($header[1]['type'])->toBe('group')
            // One non-bulk child is enough to keep the group always visible.
            ->and($header[1]['bulk'])->toBeFalse()
            ->and(array_column($header[1]['actions'], 'name'))->toBe(['plainOne', 'bulkTwo']);
    });

    it('teleports a custom header() view instead of serializing it', function (): void {
        UserResource::$header = fn () => view('fixtures.table-header');
        UserResource::$heading = 'Ignored while a custom header exists';

        $html = livewire(VueListUsers::class)->html();

        // The view is rendered by FILAMENT, into an Alpine teleport template
        // aimed at a physical slot — its Alpine/Livewire bindings survive.
        expect($html)->toContain('data-villament-header-slot="header"')
            ->toContain('x-teleport="[data-villament-header-slot=\'header\']')
            ->toContain('fi-fixture-table-header')
            ->toContain('x-data="{ open: false }"')
            ->toContain('wire:click="$refresh"');

        // The island is told to open the slot; the heading still travels, but
        // the client renders only the slot (stock's own `@if ($header)` branch).
        preg_match('/<script type="application\/json" data-villament-config>(.*?)<\/script>/s', $html, $matches);
        $schema = json_decode($matches[1], true, flags: JSON_THROW_ON_ERROR)['schema'];

        expect($schema['header']['hasCustomView'])->toBeTrue();
    });

    it('gives an element-less header a root element to teleport', function (): void {
        // Alpine teleports `template.content...firstElementChild`, so a bare
        // string header would make that null and throw — and a multi-root view
        // would lose everything after its first element.
        UserResource::$header = fn (): Htmlable => new HtmlString('abc<p>def</p>ghi');

        $html = livewire(VueListUsers::class)->html();

        expect($html)->toContain('<div data-villament-header-view style="display: contents">')
            ->toContain('abc<p>def</p>ghi');

        // The wrapper sits INSIDE the teleport template, so it is what Alpine
        // clones — the whole header travels, not just the `<p>`.
        preg_match('/<template x-teleport="\[data-villament-header-slot[^"]*"\s*>(.*?)<\/template>/s', $html, $matches);

        expect($matches[1])->toContain('data-villament-header-view')
            ->toContain('abc')
            ->toContain('ghi');
    });

    it('reports no custom header view by default', function (): void {
        $html = livewire(VueListUsers::class)->html();

        expect(tableActionsConfig()['schema']['header']['hasCustomView'])->toBeFalse()
            ->and($html)->not->toContain('data-villament-header-slot');
    });

    it('drops invisible header actions before they reach the client', function (): void {
        UserResource::$headerActions = fn (): array => [
            Action::make('visibleOne')->action(fn () => null),
            Action::make('hiddenOne')->action(fn () => null)->hidden(),
        ];

        expect(array_column(tableActionsConfig()['schema']['actions']['header'], 'name'))
            ->toBe(['visibleOne']);
    });
});

describe('bulk actions', function (): void {
    it('drops invisible bulk actions before they reach the client, like header and toolbar actions', function (): void {
        UserResource::$toolbarActions = fn (): array => [
            BulkAction::make('visibleStandalone')->action(fn () => null),
            BulkAction::make('hiddenStandalone')
                ->url('https://example.test/hidden-standalone')
                ->hidden(),
            BulkActionGroup::make([
                BulkAction::make('visibleGrouped')->action(fn () => null),
                BulkAction::make('hiddenGrouped')->action(fn () => null)->hidden(),
            ]),
            // Every child hidden: the group itself must not ship either, or
            // the island renders a dropdown that opens empty.
            BulkActionGroup::make([
                BulkAction::make('hiddenOnly')->action(fn () => null)->hidden(),
            ]),
            // A mixed group splits — its hidden bulk child is dropped from
            // the bulk half without taking the visible toolbar child with it.
            ActionGroup::make([
                Action::make('visiblePlain')->action(fn () => null),
                BulkAction::make('hiddenMixed')->action(fn () => null)->hidden(),
                BulkAction::make('visibleMixed')->action(fn () => null),
            ]),
        ];

        $actions = tableActionsConfig()['schema']['actions'];
        $bulk = $actions['bulk'];

        // Standalone, then the two groups that still have a visible child —
        // the all-hidden group is gone entirely.
        expect($bulk)->toHaveCount(3)
            ->and($bulk[0]['name'])->toBe('visibleStandalone')
            ->and(array_column($bulk[1]['actions'], 'name'))->toBe(['visibleGrouped'])
            ->and(array_column($bulk[2]['actions'], 'name'))->toBe(['visibleMixed'])
            ->and(array_column($actions['toolbar'][0]['actions'], 'name'))->toBe(['visiblePlain']);

        // Nothing about a hidden action travels: no name, no label, no url.
        $payload = json_encode($bulk, flags: JSON_THROW_ON_ERROR);

        expect($payload)->not->toContain('hiddenStandalone')
            ->not->toContain('hiddenGrouped')
            ->not->toContain('hiddenOnly')
            ->not->toContain('hiddenMixed')
            ->not->toContain('hidden-standalone');
    });
});

describe('record classes', function (): void {
    it('omits the key entirely when the table sets none', function (): void {
        User::factory()->create(['name' => 'Plain Row']);

        expect(tableActionsRecord('Plain Row'))->not->toHaveKey('classes');
    });

    it('resolves a string, a list and a conditional map to the same shape', function (): void {
        User::factory()->create(['name' => 'Classy Row', 'status' => 'active']);

        UserResource::$recordClasses = 'ring-1 ring-primary';
        expect(tableActionsRecord('Classy Row')['classes'])->toBe(['ring-1', 'ring-primary']);

        UserResource::$recordClasses = ['ring-1', 'ring-primary'];
        expect(tableActionsRecord('Classy Row')['classes'])->toBe(['ring-1', 'ring-primary']);

        // Laravel's conditional form — resolved here, so the client never has
        // to re-implement `Arr::toCssClasses`.
        UserResource::$recordClasses = ['ring-1' => true, 'opacity-50' => false];
        expect(tableActionsRecord('Classy Row')['classes'])->toBe(['ring-1']);
    });

    it('evaluates the closure per record with the record injected', function (): void {
        UserResource::$recordClasses = fn (User $record): array => [
            'fi-highlight' => $record->status === 'active',
        ];

        User::factory()->create(['name' => 'Active Row', 'status' => 'active']);
        User::factory()->create(['name' => 'Pending Row', 'status' => 'pending']);

        expect(tableActionsRecord('Active Row')['classes'])->toBe(['fi-highlight'])
            ->and(tableActionsRecord('Pending Row'))->not->toHaveKey('classes');
    });
});

describe('empty state', function (): void {
    it('renders the whole empty state natively, into a teleport slot', function (): void {
        UserResource::$emptyStateHeading = 'Nobody yet';
        UserResource::$emptyStateDescription = 'Invite someone to get started.';
        UserResource::$emptyStateActions = fn (): array => [
            CreateAction::make()->label('Invite a user'),
        ];

        $html = livewire(VueListUsers::class)->html();

        expect($html)->toContain('data-villament-empty-state-slot="empty-state"')
            // Stock's own markup, rendered by Filament — heading override
            // included (it used to be read straight from the translation).
            ->toContain('class="fi-ta-empty-state"')
            ->toContain('Nobody yet')
            ->toContain('<p class="fi-ta-empty-state-description">')
            ->toContain('Invite someone to get started.')
            ->toContain('fi-ta-actions fi-align-center fi-wrapped')
            ->toContain('Invite a user');
    });

    it('renders the empty state even while the table HAS records', function (): void {
        // Unlike stock's `@if ($hasEmptyState)`: emptiness is decided by the
        // island's own fetches, long after Blade ran, so the markup has to
        // already be there for the island to reveal.
        User::factory()->count(3)->create();

        expect(livewire(VueListUsers::class)->html())
            ->toContain('data-villament-empty-state-slot="empty-state"')
            ->toContain('class="fi-ta-empty-state"');
    });

    it('lets a custom emptyState() view replace the block, bindings intact', function (): void {
        UserResource::$emptyState = fn () => view('fixtures.table-empty-state');
        UserResource::$emptyStateHeading = 'Ignored while a custom view exists';

        $html = livewire(VueListUsers::class)->html();

        expect($html)->toContain('fi-fixture-empty-state')
            ->toContain('x-data="{ shown: true }"')
            ->toContain('wire:click="$refresh"')
            // Stock's `@if ($emptyState = $getEmptyState())` branch — the
            // default block is not rendered at all.
            ->not->toContain('fi-ta-empty-state-heading');
    });

    it('ships no empty-state text or icon in the schema any more', function (): void {
        $schema = tableActionsConfig()['schema'];

        expect($schema)->not->toHaveKey('emptyState')
            ->and($schema['icons'])->not->toHaveKey('empty')
            ->and($schema['strings'])->not->toHaveKey('emptyHeading');
    });
});

describe('record actions position', function (): void {
    it('defaults to the trailing cell', function (): void {
        // A columns-layout table resolves to `AfterColumns`; the island puts
        // both trailing positions in the same slot.
        expect(tableActionsConfig()['schema']['recordActions'])->toMatchArray([
            'position' => 'AfterColumns',
            'alignmentClass' => null,
            'columnLabel' => null,
        ]);
    });

    it('carries BeforeColumns and BeforeCells through', function (): void {
        UserResource::$recordActionsPosition = RecordActionsPosition::BeforeColumns;
        expect(tableActionsConfig()['schema']['recordActions']['position'])->toBe('BeforeColumns');

        UserResource::$recordActionsPosition = RecordActionsPosition::BeforeCells;
        expect(tableActionsConfig()['schema']['recordActions']['position'])->toBe('BeforeCells');
    });

    it('maps the alignment to stock\'s own class, with none for the end default', function (): void {
        UserResource::$recordActionsAlignment = Alignment::Center->value;
        expect(tableActionsConfig()['schema']['recordActions']['alignmentClass'])->toBe('fi-align-center');

        UserResource::$recordActionsAlignment = Alignment::Start->value;
        expect(tableActionsConfig()['schema']['recordActions']['alignmentClass'])->toBe('fi-align-start');

        // End/Right is the default look — stock emits NO alignment class there.
        UserResource::$recordActionsAlignment = Alignment::End->value;
        expect(tableActionsConfig()['schema']['recordActions']['alignmentClass'])->toBeNull();
    });

    it('carries the actions column label and the pluralized default heading', function (): void {
        UserResource::$recordActionsColumnLabel = 'Do things';

        $schema = tableActionsConfig()['schema'];

        expect($schema['recordActions']['columnLabel'])->toBe('Do things')
            // The empty header cell's accessible name, pluralized on the
            // number of record actions exactly as stock's trans_choice is.
            ->and($schema['strings']['recordActionsHeading'])->not->toBeEmpty();
    });
});

describe('action trigger variants', function (): void {
    it('serializes a link trigger with the finished Filament class string', function (): void {
        User::factory()->create(['name' => 'Trigger Link', 'is_admin' => false]);

        $edit = tableActionsTrigger('Trigger Link', 'edit');

        expect($edit['view'])->toBe('link')
            ->and($edit['tag'])->toBe('a')
            ->and($edit['class'])->toStartWith('fi-ac-link-action fi-link fi-size-sm')
            ->and($edit['labelHidden'])->toBeFalse()
            ->and($edit['iconPosition'])->toBe('before');
    });

    it('honors modifyUngroupedRecordActionsUsing (the docs\' iconButton example)', function (): void {
        UserResource::$modifyUngroupedRecordActions = fn (Action $action) => $action->iconButton();

        User::factory()->create(['name' => 'Trigger Icon', 'is_admin' => false]);

        $edit = tableActionsTrigger('Trigger Icon', 'edit');

        expect($edit['view'])->toBe('iconButton')
            ->and($edit['class'])->toStartWith('fi-ac-icon-btn-action fi-icon-btn fi-size-sm')
            // The label survives as the accessible name / title only.
            ->and($edit['label'])->toBe('Edit');
    });

    it('serializes button, badge, tooltip, size, hiddenLabel and counter badge', function (): void {
        UserResource::$modifyUngroupedRecordActions = fn (Action $action) => $action
            ->button()
            ->size('lg')
            ->tooltip('Change this user')
            ->hiddenLabel()
            ->badge('3')
            ->badgeColor('danger');

        User::factory()->create(['name' => 'Trigger Button', 'is_admin' => false]);

        $edit = tableActionsTrigger('Trigger Button', 'edit');

        expect($edit['view'])->toBe('button')
            ->and($edit['class'])->toContain('fi-btn')->toContain('fi-size-lg')
            ->and($edit['tooltip'])->toBe('Change this user')
            ->and($edit['labelHidden'])->toBeTrue()
            ->and($edit['badge'])->toBe('3')
            ->and($edit['badgeClass'])->toContain('fi-badge')->toContain('fi-color-danger');
    });

    it('serializes a disabled action as a button, never an anchor', function (): void {
        UserResource::$modifyUngroupedRecordActions = fn (Action $action) => $action->disabled();

        User::factory()->create(['name' => 'Trigger Disabled', 'is_admin' => false]);

        $edit = tableActionsTrigger('Trigger Disabled', 'edit');

        expect($edit['disabled'])->toBeTrue()
            ->and($edit['tag'])->toBe('button')
            ->and($edit['url'])->toBeNull()
            ->and($edit['class'])->toContain('fi-disabled');
    });

    it('carries an action\'s extraAttributes as a map, never as html', function (): void {
        UserResource::$modifyUngroupedRecordActions = fn (Action $action) => $action
            ->extraAttributes(['data-test' => 'edit-action']);

        User::factory()->create(['name' => 'Trigger Attrs', 'is_admin' => false]);

        expect(tableActionsTrigger('Trigger Attrs', 'edit')['extraAttributes'])
            ->toBe(['data-test' => 'edit-action']);
    });

    it('serializes a grouped bulk action as a dropdown item, not a button', function (): void {
        // Only the GROUP can tell its children they render as dropdown items;
        // reading the flat action list would leave them on the standalone view.
        $delete = tableActionsConfig()['schema']['actions']['bulk'][0]['actions'][0];

        expect($delete['view'])->toBe('grouped')
            ->and($delete['class'])->toStartWith('fi-ac-grouped-action fi-dropdown-list-item')
            // DeleteBulkAction is danger-colored, so the ItemComponent TEXT
            // shades follow (no background — that is the button component's).
            ->and($delete['class'])->toContain('fi-color fi-color-danger')
            ->and($delete['class'])->not->toContain('fi-bg-color-')
            ->and($delete['label'])->toBe('Delete selected');
    });

    it('drops the x-show and x-cloak BulkAction adds, and keeps the developer\'s own attributes', function (): void {
        // Stock's `x-show="getSelectedRecordsCount()"` calls a function of its
        // table Alpine component, which the island is not: the item came out
        // hidden and the group opened empty. The island shows bulk actions
        // only while records are selected anyway.
        UserResource::$headerActions = fn (): array => [
            BulkAction::make('archiveSelected')
                ->extraAttributes(['data-test' => 'archive'])
                ->action(fn () => null),
        ];

        $delete = tableActionsConfig()['schema']['actions']['bulk'][0]['actions'][0];
        $archive = tableActionsConfig()['schema']['actions']['header'][0];

        expect($delete['extraAttributes'])->toBe([])
            ->and($archive['extraAttributes'])->toBe(['data-test' => 'archive']);
    });

    it('keeps an x-show the developer wrote on a bulk action', function (): void {
        UserResource::$headerActions = fn (): array => [
            BulkAction::make('archiveSelected')
                ->extraAttributes(['x-show' => 'open'])
                ->action(fn () => null),
        ];

        expect(tableActionsConfig()['schema']['actions']['header'][0]['extraAttributes'])
            ->toMatchArray(['x-show' => 'open']);
    });

    it('renders an uncolored dropdown item with no color classes at all', function (): void {
        UserResource::$headerActions = fn (): array => [
            ActionGroup::make([
                Action::make('plainGrouped')->action(fn () => null),
            ]),
        ];

        // ItemComponent has a gray default (HasDefaultGrayColor) — same as stock.
        expect(tableActionsConfig()['schema']['actions']['header'][0]['actions'][0]['class'])
            ->toBe('fi-ac-grouped-action fi-dropdown-list-item');
    });
});

describe('action payload compaction', function (): void {
    it('factors record-invariant fields into one copy per response', function (): void {
        // Non-admins only, and filtered: the acting user IS an admin, and the
        // policy hides `edit` on admins.
        User::factory()->count(4)->sequence(fn ($sequence): array => ['name' => "Compact {$sequence->index}"])
            ->create(['is_admin' => false]);

        $payload = getJson('/admin/villament/users/data?columnSearches[name]=Compact')->assertOk()->json();

        // Everything but the url is the same on every row, so the defaults
        // carry it and each record's delta is just its own url.
        expect($payload['actionDefaults']['edit'])->toHaveKeys(['label', 'iconHtml', 'class', 'view', 'tag'])
            ->and($payload['actionDefaults']['edit'])->not->toHaveKey('url')
            ->and(array_keys($payload['records'][0]['actions']['edit']))->toBe(['url'])
            ->and($payload['records'][0]['actions']['edit']['url'])
            ->toContain('/edit');
    });

    it('names every visible action explicitly, so an empty delta still renders', function (): void {
        User::factory()->count(3)->sequence(fn ($sequence): array => ['name' => "Named {$sequence->index}"])
            ->create(['is_admin' => false]);

        $record = getJson('/admin/villament/users/data?columnSearches[name]=Named')->assertOk()->json('records.0');

        // `delete` has no per-record field at all — its delta is empty. Absence
        // can no longer mean "hidden", which is exactly what `actionNames` is for.
        expect($record['actionNames'])->toBe(['edit', 'delete'])
            ->and($record['actions']['delete'])->toBe([]);
    });

    it('keeps a genuinely varying field per record', function (): void {
        UserResource::$modifyUngroupedRecordActions = fn (Action $action) => $action
            ->label(fn (User $record): string => "Edit {$record->name}");

        User::factory()->create(['name' => 'Vary Ann', 'is_admin' => false]);
        User::factory()->create(['name' => 'Vary Bob', 'is_admin' => false]);

        $payload = getJson('/admin/villament/users/data?columnSearches[name]=Vary&sort=name:asc')
            ->assertOk()
            ->json();

        // The label differs row to row, so it cannot be a default.
        expect($payload['actionDefaults']['edit'])->not->toHaveKey('label')
            ->and($payload['records'][0]['actions']['edit']['label'])->toBe('Edit Vary Ann')
            ->and($payload['records'][1]['actions']['edit']['label'])->toBe('Edit Vary Bob');
    });

    it('takes an action\'s defaults only from the records where it is visible', function (): void {
        // The policy denies `update` on admins, so `edit` is visible on some
        // rows and absent on others.
        User::factory()->create(['name' => 'Zed Plain', 'is_admin' => false]);
        User::factory()->admin()->create(['name' => 'Zed Admin']);

        $payload = getJson('/admin/villament/users/data?columnSearches[name]=Zed&sort=name:asc')
            ->assertOk()
            ->json();

        $byKey = collect($payload['records'])->keyBy(fn (array $record): string => implode(',', $record['actionNames']));

        expect($byKey->keys()->sort()->values()->all())->toBe(['delete', 'edit,delete'])
            // Still a real default, derived from the one row that has it.
            ->and($payload['actionDefaults']['edit']['label'])->toBe('Edit');
    });

    it('puts everything in the defaults on a single-record page', function (): void {
        User::factory()->create(['name' => 'Only One', 'is_admin' => false]);

        $payload = getJson('/admin/villament/users/data?columnSearches[name]=Only+One')
            ->assertOk()
            ->json();

        // The degenerate case: "identical across all records" is everything.
        expect($payload['records'])->toHaveCount(1)
            ->and($payload['records'][0]['actions']['edit'])->toBe([])
            ->and($payload['actionDefaults']['edit']['url'])->toContain('/edit');
    });

    it('emits an empty defaults map for an empty page and for groupsOnly', function (): void {
        expect(getJson('/admin/villament/users/data?search=nothingmatchesthis')->assertOk()->json('actionDefaults'))
            ->toBe([]);

        UserResource::$groupsOnly = true;

        try {
            $payload = getJson('/admin/villament/users/data?grouping=status')->assertOk()->json();

            expect($payload['records'])->toBe([])
                ->and($payload['actionDefaults'])->toBe([]);
        } finally {
            UserResource::$groupsOnly = false;
        }
    });

    it('compacts the FIRST-PAINT payload too, not just the endpoint', function (): void {
        User::factory()->count(3)->create(['is_admin' => false]);

        $initial = tableActionsConfig()['initialData'];

        // Without this the table would render its actions from deltas alone
        // until the first refetch.
        expect($initial)->toHaveKey('actionDefaults')
            ->and($initial['actionDefaults']['edit']['label'])->toBe('Edit')
            ->and($initial['records'][0])->toHaveKey('actionNames');
    });
});

describe('record selection', function (): void {
    it('reports Filament\'s own selection answer, not "are there bulk actions"', function (): void {
        // The fixture has a DeleteBulkAction, so selection is on by default.
        expect(tableActionsConfig()['schema']['selection']['enabled'])->toBeTrue();

        UserResource::$selectable = false;

        expect(tableActionsConfig()['schema']['selection']['enabled'])->toBeFalse();
    });

    it('carries every selection option through', function (): void {
        UserResource::$maxSelectableRecords = 4;
        UserResource::$selectCurrentPageOnly = true;
        UserResource::$selectGroupsOnly = true;
        UserResource::$disabledSelection = true;
        UserResource::$checksIfRecordIsSelectable = true;

        expect(tableActionsConfig()['schema']['selection'])->toMatchArray([
            'enabled' => true,
            'disabled' => true,
            'maxRecords' => 4,
            'currentPageOnly' => true,
            'groupsOnly' => true,
            'checksIfRecordIsSelectable' => true,
        ]);
    });

    it('omits the per-record selectable flag unless the table checks for it', function (): void {
        User::factory()->create(['name' => 'Selectable Off', 'status' => 'archived']);

        expect(tableActionsRecord('Selectable Off'))->not->toHaveKey('selectable');

        UserResource::$checksIfRecordIsSelectable = true;

        expect(tableActionsRecord('Selectable Off')['selectable'])->toBeFalse();
    });

    it('evaluates checkIfRecordIsSelectableUsing per record', function (): void {
        UserResource::$checksIfRecordIsSelectable = true;

        User::factory()->create(['name' => 'Selectable Yes', 'status' => 'active']);
        User::factory()->create(['name' => 'Selectable No', 'status' => 'pending']);

        expect(tableActionsRecord('Selectable Yes')['selectable'])->toBeTrue()
            ->and(tableActionsRecord('Selectable No')['selectable'])->toBeFalse();
    });

    it('ships the selectable total, narrowed by the selectability check', function (): void {
        User::factory()->count(3)->create(['status' => 'active']);
        User::factory()->count(2)->create(['status' => 'pending']);

        // Acting user + 5 = 6 records; all of them selectable by default.
        $total = getJson('/admin/villament/users/data')->assertOk()->json('meta.allSelectableCount');

        expect($total)->toBe(6);

        UserResource::$checksIfRecordIsSelectable = true;

        // Only the active ones now: the acting user + 3.
        expect(getJson('/admin/villament/users/data')->assertOk()->json('meta.allSelectableCount'))
            ->toBe(4);
    });

    it('reports no selectable total when selection is off', function (): void {
        UserResource::$selectable = false;

        expect(getJson('/admin/villament/users/data')->assertOk()->json('meta.allSelectableCount'))
            ->toBeNull();
    });
});
