<?php

declare(strict_types=1);

namespace Zvizvi\Villament\Tests\Fixtures\Pages;

use Filament\Forms\Components\Builder;
use Filament\Forms\Components\Builder\Block;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Pages\Page;
use Filament\Schemas\Schema;
use Zvizvi\Villament\Forms\ClientRepeater;

/**
 * Two Builder block types that each hold a `ClientRepeater` under the SAME
 * name: their state paths differ only by the block's item key, so they
 * look alike to anything keyed by the path alone.
 *
 * @property-read Schema $form
 */
class BuilderRepeaterPage extends Page
{
    protected static ?string $slug = 'builder-repeater';

    protected string $view = 'fixtures.repeater-form-page';

    /** @var array<string, mixed>|null */
    public ?array $data = [];

    /** @var array<string, mixed>|null */
    public ?array $saved = null;

    public function mount(): void
    {
        $this->form->fill([
            'blocks' => [
                ['type' => 'plain', 'data' => ['items' => [['name' => 'a']]]],
                ['type' => 'searchable', 'data' => ['items' => [['name' => 'b', 'role' => null]]]],
            ],
        ]);
    }

    public function form(Schema $schema): Schema
    {
        return $schema
            ->statePath('data')
            ->components([
                Builder::make('blocks')->blocks([
                    // Fully client-renderable: rendered in the browser.
                    Block::make('plain')->schema([
                        ClientRepeater::make('items')->schema([
                            TextInput::make('name'),
                        ]),
                    ]),
                    // A searchable select is a server unit: by default the
                    // server renders this one's rows whole.
                    Block::make('searchable')->schema([
                        ClientRepeater::make('items')->schema([
                            TextInput::make('name'),
                            Select::make('role')->searchable()->options(['admin' => 'Admin', 'member' => 'Member']),
                        ]),
                    ]),
                ]),
            ]);
    }

    public function save(): void
    {
        $this->saved = $this->form->getState();
    }
}
