class CreateScans < ActiveRecord::Migration[8.0]
  def change
    create_table :scans do |t|
      t.text :text
      t.string :category
      t.datetime :recognized_at

      t.timestamps
    end
    add_index :scans, :category
  end
end
